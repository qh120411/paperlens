import asyncio
import hashlib
import json
import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import fitz
import httpx
from fastapi.testclient import TestClient
import app
from backend import db


class ProjectLayoutTests(unittest.TestCase):
    def test_local_data_paths_stay_beside_app(self):
        root = Path(app.__file__).resolve().parent
        self.assertEqual(app.ROOT, root)
        self.assertEqual(db.DATABASE, root / "paperlens.sqlite3")
        self.assertEqual(app.glossary.GLOBAL_FILE, root / "glossary.json")


class PaperLensTests(unittest.TestCase):
    def setUp(self):
        app.DOCUMENTS.clear()
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        for module, name in ((db, "DATABASE"), (app.glossary, "GLOBAL_FILE")):
            setting = patch.object(module, name, Path(directory.name) / name)
            setting.start()
            self.addCleanup(setting.stop)
        self.client = TestClient(app.app)
    def make_pdf(self):
        with fitz.open() as doc:
            p = doc.new_page()
            p.insert_text((50,50),"Knowledge distillation transfers information.")
            p.insert_text((50,120),"The student learns from the teacher.")
            return doc.tobytes()
    def test_demo_and_cache(self):
        data = self.client.post("/api/demo").json()
        self.assertEqual(len(data["pages"]), 2)
        self.assertEqual(data["block_count"], 18)
        for page in data["pages"]:
            for b in page["blocks"]:
                res = self.client.post(f"/api/documents/{data['id']}/translate",json={"block_id":b["id"]})
                self.assertEqual(res.status_code,200,(b,res.text))
                self.assertTrue(res.json()["translation"])
        again=self.client.post(f"/api/documents/{data['id']}/translate",json={"block_id":data["pages"][0]["blocks"][0]["id"]})
        self.assertTrue(again.json()["cached"])
    def test_upload_render_and_unconfigured(self):
        res=self.client.post("/api/documents",files={"file":("paper.pdf",self.make_pdf(),"application/pdf")})
        self.assertEqual(res.status_code,200,res.text)
        doc=res.json()
        self.assertEqual(doc["block_count"],2)
        png=self.client.get(f"/api/documents/{doc['id']}/pages/1.png")
        self.assertEqual(png.status_code,200)
        self.assertTrue(png.content.startswith(b"\x89PNG"))
        with patch.object(app,"config",return_value={"base":"","key":"","model":""}):
            r=self.client.post(f"/api/documents/{doc['id']}/translate",json={"block_id":"1-1"})
            self.assertEqual(r.status_code,503)
    def test_translation_with_mock_api(self):
        doc=self.client.post("/api/documents",files={"file":("paper.pdf",self.make_pdf(),"application/pdf")}).json()
        requests=[]
        class FakeClient:
            def __init__(self,**kwargs): pass
            async def __aenter__(self): return self
            async def __aexit__(self,*args): pass
            async def post(self,url,**kwargs):
                requests.append((url,kwargs))
                return httpx.Response(200,request=httpx.Request("POST",url),json={"choices":[{"message":{"content":"Chưng cất tri thức truyền thông tin."}}]})
        with patch.object(app,"config",return_value={"base":"https://example.invalid/v1","key":"test","model":"test-model"}), patch.object(httpx,"AsyncClient",FakeClient):
            r=self.client.post(f"/api/documents/{doc['id']}/translate",json={"block_id":"1-1"})
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(r.json()["translation"],"Chưng cất tri thức truyền thông tin.")
            self.assertEqual(requests[0][0],"https://example.invalid/v1/chat/completions")
            self.assertIn("TARGET:\nKnowledge distillation",requests[0][1]["json"]["messages"][1]["content"])

    def test_clean_prompt_text_preserves_paragraphs_and_inline_hyphens(self):
        source = "A multi-view archi-  \r\n  tecture\r\nworks.\r\n \r\nSec\u00ad\nond paragraph."
        self.assertEqual(app.clean_prompt_text(source), "A multi-view architecture works.\n\nSecond paragraph.")
        self.assertEqual(app.clean_prompt_text("10-\n20\n-\nitem"), "10- 20 - item")
        self.assertEqual(app.clean_prompt_text(""), "")

    def test_prompt_cleans_all_three_blocks_and_keeps_original_text(self):
        sources = [
            "The pre-\nvious line\nends here.",
            "This archi-\ntecture works\nwell.",
            "The fol-\nlowing line\nstarts here.",
        ]
        with fitz.open() as pdf:
            page = pdf.new_page()
            for index, source in enumerate(sources):
                page.insert_text((50, 50 + 100 * index), source)
            upload = self.client.post("/api/documents", files={"file": ("wraps.pdf", pdf.tobytes())})
        self.assertEqual(upload.status_code, 200, upload.text)
        doc = upload.json()
        self.assertEqual([block["text"] for block in doc["pages"][0]["blocks"]], sources)
        path = f"/api/documents/{doc['id']}"
        config = {"base": "https://example.invalid/v1", "key": "test", "model": "test-model"}
        reply = httpx.Response(200, request=httpx.Request("POST", config["base"]),
                               json={"choices": [{"message": {"content": "Bản dịch"}}]})
        with patch.object(app, "config", return_value=config), patch.object(httpx.AsyncClient, "post", return_value=reply) as post:
            response = self.client.post(path + "/translate", json={"block_id": "1-2"})
        self.assertEqual(response.status_code, 200, response.text)
        prompt = post.call_args.kwargs["json"]["messages"][1]["content"]
        self.assertEqual(prompt, (
            "CONTEXT BEFORE:\nThe previous line ends here.\n\n"
            "TARGET:\nThis architecture works well.\n\n"
            "CONTEXT AFTER:\nThe following line starts here."
        ))
        self.assertEqual(self.client.get(path).json()["pages"], doc["pages"])

    def test_existing_glossaries_survive_storage_refactor(self):
        raw = self.make_pdf()
        pdf_hash = hashlib.sha256(raw).hexdigest()
        generated = {"teacher": "giáo viên"}
        overrides = {"student": "sinh viên"}
        # Reproduce the original schema independently of the current initializer.
        with closing(sqlite3.connect(db.DATABASE)) as conn, conn:
            conn.execute("""CREATE TABLE glossaries (
                pdf_hash TEXT PRIMARY KEY,
                generated TEXT,
                overrides TEXT NOT NULL DEFAULT '{}'
            )""")
            conn.execute(
                "INSERT INTO glossaries VALUES (?, ?, ?)",
                (pdf_hash, json.dumps(generated), json.dumps(overrides)),
            )
            conn.execute("INSERT INTO glossaries (pdf_hash) VALUES ('other')")

        doc = self.client.post("/api/documents", files={"file": ("old.pdf", raw)}).json()
        path = f"/api/documents/{doc['id']}/glossary"
        with patch.object(app, "chat") as chat:
            cached = self.client.post(path + "/generate")
            chat.assert_not_called()
        self.assertEqual(cached.json(), {"global": {}, "generated": generated, "overrides": overrides})
        edited = {"student": "học sinh"}
        self.assertEqual(self.client.put(path, json=edited).status_code, 200)
        with closing(sqlite3.connect(db.DATABASE)) as conn:
            row = conn.execute(
                "SELECT generated, overrides FROM glossaries WHERE pdf_hash = ?", (pdf_hash,)
            ).fetchone()
            self.assertEqual(json.loads(row[0]), generated)
            self.assertEqual(json.loads(row[1]), edited)
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM glossaries").fetchone()[0], 2)

    def test_glossary_matching_and_input_budget(self):
        tables = {
            "global": {"AI": "AI", "net": "mạng", "C++": "C++", "loss function": "hàm mất mát"},
            "generated": {"ai": "trí tuệ nhân tạo", "C++": "ngôn ngữ C++"},
            "overrides": {"Ai": "AI"},
        }
        hints = app.glossary.prompt_hints(tables, "AI, Internet, C++ and LOSS FUNCTION.")
        self.assertEqual(json.loads(hints), {"Ai": "AI", "C++": "ngôn ngữ C++", "loss function": "hàm mất mát"})
        self.assertEqual(app.glossary.prompt_hints(tables, "training network"), "")
        for size in (2, 100):
            tables["generated"] = {f"term{i}": "a" * size for i in range(20)}
            hints = app.glossary.prompt_hints(tables, " ".join(tables["generated"]))
            self.assertLessEqual(len(hints), 240)
            self.assertEqual(len(json.loads(hints)), 6 if size == 2 else 2)

    def test_glossary_cached_by_pdf_and_used_only_on_target(self):
        raw = self.make_pdf()
        config = {"base": "https://example.invalid/v1", "key": "fake", "model": "test"}
        app.glossary.GLOBAL_FILE.write_text('{"teacher":"GV","information":"thông tin"}', encoding="utf-8")

        def upload():
            result = self.client.post("/api/documents", files={"file": ("paper.pdf", raw)})
            return "/api/documents/" + result.json()["id"]

        def reply(text):
            return httpx.Response(200, request=httpx.Request("POST", config["base"]),
                                  json={"choices": [{"message": {"content": text}}]})

        with patch.object(app, "config", return_value=config), patch.object(httpx.AsyncClient, "post") as post:
            post.side_effect = [
                reply('```json\n{"distillation":"chưng cất","unknown":"khác"}\n```'),
                reply("Bản dịch"),
            ]
            path = upload()
            self.assertIsNone(self.client.get(path + "/glossary").json()["generated"])
            terms = {"Distillation": "chưng cất tri thức"}
            self.client.put(path + "/glossary", json=terms)
            post.assert_not_called()
            result = self.client.post(path + "/glossary/generate")
            self.assertEqual(result.json()["generated"], {"distillation": "chưng cất"})
            self.assertEqual(result.json()["overrides"], terms)
            app.DOCUMENTS.clear()
            path = upload()
            self.assertEqual(self.client.post(path + "/glossary/generate").json(), result.json())
            self.assertEqual(post.call_count, 1)
            translated = self.client.post(path + "/translate", json={"block_id": "1-1"})
            self.assertEqual(translated.status_code, 200)
            prompt = post.call_args.kwargs["json"]["messages"][1]["content"]
            hints = prompt.split("\n\n")[0]
            self.assertIn("chưng cất tri thức", hints)
            self.assertIn("thông tin", hints)
            self.assertNotIn("teacher", hints)
            self.assertNotIn("GV", prompt)
            different = app.put_document(app.make_demo_pdf(), "paper.pdf")
            other = self.client.get(f"/api/documents/{different['id']}/glossary").json()
            self.assertIsNone(other["generated"])
            self.assertEqual(other["overrides"], {})

    def test_concurrent_glossary_generation_uses_one_api_call(self):
        raw = self.make_pdf()
        first = app.put_document(raw, "paper.pdf")
        second = app.put_document(raw, "renamed.pdf")
        config = {"base": "https://example.invalid/v1", "key": "fake", "model": "test"}

        async def generate(*args):
            await asyncio.sleep(0)
            return '{"teacher":"giáo viên"}'

        async def run():
            return await asyncio.gather(app.generate_glossary(first["id"]), app.generate_glossary(second["id"]))

        with patch.object(app, "config", return_value=config), patch.object(app, "chat", side_effect=generate) as chat:
            results = asyncio.run(run())
            chat.assert_awaited_once()
        self.assertEqual(results[0]["generated"], {"teacher": "giáo viên"})
        self.assertEqual(results[0], results[1])

    def test_glossary_sample_limit_retry_and_demo(self):
        path = "/api/documents/" + app.put_document(app.make_demo_pdf(), "test.pdf")["id"]
        config = {"base": "https://example.invalid/v1", "key": "fake", "model": "test"}
        with patch.object(app, "config", return_value=config), patch.object(app, "chat") as chat:
            chat.side_effect = ["invalid JSON", "{}"]
            demo = self.client.post("/api/demo").json()
            self.assertEqual(self.client.post(f"/api/documents/{demo['id']}/glossary/generate").status_code, 400)
            chat.assert_not_called()
            self.assertEqual(self.client.post(path + "/glossary/generate").status_code, 502)
            self.assertIsNone(self.client.get(path + "/glossary").json()["generated"])
            self.assertEqual(self.client.post(path + "/glossary/generate").json()["generated"], {})
            self.client.post(path + "/glossary/generate")
            self.assertEqual(chat.call_count, 2)
            self.assertLessEqual(len(chat.call_args.args[2]), 1200)
        sample = app.glossary.sample(["Title", "Abstract " + "a" * 1000, "b" * 900, "c" * 900, "d" * 900, "e" * 900])
        self.assertIn("Abstract", sample)
        self.assertLessEqual(len(sample), 1200)

    def test_translation_configuration(self):
        with patch.dict(os.environ, {"TRANSLATION_MODEL": "gemini-test", "TRANSLATION_API_KEY": "fake"}, clear=True):
            self.assertEqual(app.config()["base"], "https://generativelanguage.googleapis.com/v1beta/openai")
            self.assertTrue(app.configured(app.config()))
            os.environ["TRANSLATION_BASE_URL"] = " "
            self.assertEqual(app.config()["base"], "https://generativelanguage.googleapis.com/v1beta/openai")
            os.environ["TRANSLATION_BASE_URL"] = "http://localhost:20128/v1/"
            self.assertEqual(app.config()["base"], "http://localhost:20128/v1")
        config = {"base": "http://127.0.0.1:20128/v1", "key": "", "model": "combo"}
        self.assertTrue(app.configured(config))
        self.assertFalse(app.configured(dict(config, base="https://generativelanguage.googleapis.com/v1beta/openai")))
        self.assertFalse(app.configured(dict(config, base=config["base"] + "/chat/completions")))

    def test_translations_survive_reopening_without_an_api(self):
        raw = self.make_pdf()
        config = {"base": "https://example.invalid/v1", "key": "fake", "model": "test"}
        expected = {"1-1": "Bản dịch thứ nhất", "1-2": "Bản dịch thứ hai"}

        def upload(name, data):
            response = self.client.post("/api/documents", files={"file": (name, data)})
            self.assertEqual(response.status_code, 200, response.text)
            return response.json()

        first = upload("paper.pdf", raw)
        path = f"/api/documents/{first['id']}"
        with patch.object(app, "config", return_value=config), patch.object(app, "chat") as chat:
            chat.side_effect = list(expected.values())
            for block_id in expected:
                response = self.client.post(path + "/translate", json={"block_id": block_id})
                self.assertFalse(response.json()["cached"])
            self.assertEqual(chat.await_count, 2)
            self.assertEqual(self.client.get(path).json()["translations"], expected)

        app.DOCUMENTS.clear()
        offline = {"base": "", "key": "", "model": ""}
        with patch.object(app, "config", return_value=offline), patch.object(app, "chat") as chat:
            reopened = upload("renamed.pdf", raw)
            self.assertEqual(reopened["translations"], expected)
            self.assertEqual(self.client.get("/api/documents").json()["documents"][0]["translated_count"], 2)
            for block_id, text in expected.items():
                response = self.client.post(f"/api/documents/{reopened['id']}/translate", json={"block_id": block_id})
                self.assertEqual(response.json(), {"cached": True, "block_id": block_id, "translation": text})
            self.assertEqual(upload("paper.pdf", app.make_demo_pdf())["translations"], {})
            chat.assert_not_called()

    def test_duplicate_uploads_share_in_flight_translation(self):
        raw = self.make_pdf()
        docs = [app.put_document(raw, name) for name in ("first.pdf", "second.pdf")]
        config = {"base": "https://example.invalid/v1", "key": "fake", "model": "test"}

        async def respond(*args):
            await asyncio.sleep(0)
            return "Bản dịch"

        async def run():
            request = app.TranslationRequest(block_id="1-1")
            return await asyncio.gather(*(app.translate(doc["id"], request) for doc in docs))

        with patch.object(app, "config", return_value=config), patch.object(app, "chat", side_effect=respond) as chat:
            results = asyncio.run(run())
            chat.assert_awaited_once()
        self.assertEqual([result["cached"] for result in results], [False, True])
        for doc in docs:
            self.assertEqual(app.document_details(doc["id"])["translations"], {"1-1": "Bản dịch"})

    def test_router_concurrency_and_incomplete_output(self):
        doc = app.put_document(self.make_pdf(), "paper.pdf")
        config = {"base": "http://127.0.0.1:20128/v1", "key": "fake", "model": "combo"}
        calls = []

        async def post(client, url, **kwargs):
            self.assertEqual(url, config["base"] + "/chat/completions")
            self.assertEqual(kwargs["headers"]["Authorization"], "Bearer fake")
            self.assertEqual(kwargs["json"]["model"], "combo")
            self.assertIs(kwargs["json"]["stream"], False)
            calls.append(url)
            await asyncio.sleep(0)
            choice = {"finish_reason": "stop" if len(calls) == 1 else "length",
                      "message": {"content": "Bản dịch"}}
            return httpx.Response(200, request=httpx.Request("POST", url), json={"choices": [choice]})

        async def run():
            req = app.TranslationRequest(block_id="1-1")
            results = await asyncio.gather(app.translate(doc["id"], req), app.translate(doc["id"], req))
            self.assertEqual(len(calls), 1)
            self.assertEqual([r["cached"] for r in results], [False, True])
            with self.assertRaises(app.HTTPException) as error:
                await app.translate(doc["id"], app.TranslationRequest(block_id="1-2"))
            self.assertEqual(error.exception.status_code, 502)
            self.assertNotIn("1-2", app.DOCUMENTS[doc["id"]]["translations"])
            self.assertEqual(db.load_translations(app.DOCUMENTS[doc["id"]]["pdf_hash"]), {"1-1": "Bản dịch"})

        with patch.object(app, "config", return_value=config), patch.object(httpx.AsyncClient, "post", post):
            asyncio.run(run())

    def test_invalid(self):
        self.assertEqual(self.client.post("/api/documents",files={"file":("bad.pdf",b"hello","application/pdf")}).status_code,422)

    def test_library_restores_each_documents_translations(self):
        self.assertEqual(self.client.get("/api/documents").json(), {"documents": [], "limit": 4})
        first = self.client.post("/api/demo").json()
        second = self.client.post("/api/documents", files={"file": ("another.pdf", self.make_pdf(), "application/pdf")}).json()
        result = self.client.post(f"/api/documents/{first['id']}/translate", json={"block_id": "1-1"}).json()
        library = self.client.get("/api/documents").json()["documents"]
        self.assertEqual({item["id"] for item in library}, {first["id"], second["id"]})
        self.assertEqual(next(item for item in library if item["id"] == first["id"])["translated_count"], 1)
        restored = self.client.get(f"/api/documents/{first['id']}").json()
        self.assertEqual(restored["translations"], {"1-1": result["translation"]})
        self.assertEqual(self.client.get(f"/api/documents/{second['id']}").json()["translations"], {})
        self.assertNotIn("raw", restored)

    def test_library_evicts_least_recently_used_document(self):
        docs = [self.client.post("/api/demo").json() for _ in range(4)]
        self.client.get(f"/api/documents/{docs[0]['id']}")
        newest = self.client.post("/api/demo").json()
        ids = [item["id"] for item in self.client.get("/api/documents").json()["documents"]]
        self.assertEqual(len(ids), 4)
        self.assertEqual(ids[0], newest["id"])
        self.assertIn(docs[0]["id"], ids)
        self.assertNotIn(docs[1]["id"], ids)
        self.assertEqual(self.client.get(f"/api/documents/{docs[1]['id']}").status_code, 404)

if __name__=="__main__":
    unittest.main()
