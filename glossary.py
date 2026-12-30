"""Local glossary storage and bounded prompt construction."""
from __future__ import annotations

import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parent
GLOBAL_FILE = ROOT / "glossary.json"
DATABASE = ROOT / "paperlens.sqlite3"
MAX_SAMPLE = 1200
MAX_HINTS = 6
MAX_HINT_CHARS = 240


def validate_terms(data: object) -> dict[str, str]:
    if not isinstance(data, dict):
        raise ValueError("Cần một bảng thuật ngữ Anh – Việt.")
    terms = {}
    for source, translation in data.items():
        if not isinstance(source, str) or not isinstance(translation, str):
            raise ValueError("Thuật ngữ và nghĩa phải là văn bản.")
        source = " ".join(source.split())
        translation = " ".join(translation.split())
        if not 1 <= len(source) <= 80 or not 1 <= len(translation) <= 120:
            raise ValueError("Mỗi thuật ngữ cần 1–80 ký tự và mỗi nghĩa cần 1–120 ký tự.")
        terms[source] = translation
    return terms


def global_terms() -> dict[str, str]:
    try:
        return validate_terms(json.loads(GLOBAL_FILE.read_text(encoding="utf-8-sig")))
    except (OSError, ValueError):
        return {}


def load(pdf_hash: str) -> dict:
    generated, overrides = None, {}
    if DATABASE.exists():
        with closing(sqlite3.connect(DATABASE)) as db:
            ensure_table(db)
            row = db.execute(
                "SELECT generated, overrides FROM glossaries WHERE pdf_hash = ?", (pdf_hash,)
            ).fetchone()
        if row:
            generated = json.loads(row[0]) if row[0] else None
            overrides = json.loads(row[1])
    return {"global": global_terms(), "generated": generated, "overrides": overrides}


def ensure_table(db: sqlite3.Connection) -> None:
    db.execute("""CREATE TABLE IF NOT EXISTS glossaries (
        pdf_hash TEXT PRIMARY KEY,
        generated TEXT,
        overrides TEXT NOT NULL DEFAULT '{}'
    )""")


def save(pdf_hash: str, *, generated: dict | None = None, overrides: dict | None = None) -> None:
    # Each write changes only its own column, including edits made while AI is working.
    with closing(sqlite3.connect(DATABASE)) as db, db:
        ensure_table(db)
        db.execute("INSERT OR IGNORE INTO glossaries (pdf_hash) VALUES (?)", (pdf_hash,))
        if generated is not None:
            db.execute("UPDATE glossaries SET generated = ? WHERE pdf_hash = ?",
                       (json.dumps(generated, ensure_ascii=False), pdf_hash))
        if overrides is not None:
            db.execute("UPDATE glossaries SET overrides = ? WHERE pdf_hash = ?",
                       (json.dumps(overrides, ensure_ascii=False), pdf_hash))


def sample(blocks: list[str]) -> str:
    """Give the title and abstract priority and include short body excerpts."""
    if not blocks:
        return ""
    abstract = next((i for i, text in enumerate(blocks[:30])
                     if re.match(r"^abstract\b", text, re.I)), 0)
    excerpts = {blocks[0]: 160}
    for text in blocks[abstract:]:
        if len(text) >= 80:
            excerpts[text] = 640
            break
    for index in (len(blocks) // 3, len(blocks) // 2, 2 * len(blocks) // 3):
        excerpts.setdefault(blocks[index], 200)
    return "\n".join(text[:limit] for text, limit in excerpts.items())[:MAX_SAMPLE]


def matches(term: str, text: str) -> bool:
    return re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text, re.I) is not None


def parse_generated(reply: str, excerpt: str) -> dict[str, str]:
    # Some compatible models wrap JSON in Markdown fences.
    body = re.sub(r"^```(?:json)?\s*", "", reply, flags=re.I).removesuffix("```")
    entries = validate_terms(json.loads(body))
    result = {}
    for term, translation in entries.items():
        if matches(term, excerpt):
            result[term] = translation
            if len(result) == 16:
                break
    return result


def prompt_hints(tables: dict, target: str) -> str:
    """Pack user corrections first, then PDF-specific terms, then global terms."""
    chosen = {}
    hints = ""
    seen = set()
    for table in (tables["overrides"], tables["generated"] or {}, tables["global"]):
        for term in sorted(table, key=len, reverse=True):
            key = term.casefold()
            if key in seen or not matches(term, target):
                continue
            seen.add(key)
            candidate = {**chosen, term: table[term]}
            encoded = json.dumps(candidate, ensure_ascii=False, separators=(",", ":"))
            if len(encoded) <= MAX_HINT_CHARS:
                chosen = candidate
                hints = encoded
                if len(chosen) == MAX_HINTS:
                    return encoded
    return hints
