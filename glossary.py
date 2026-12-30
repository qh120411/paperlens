"""Chọn mẫu từ PDF và lọc các thuật ngữ phù hợp với đoạn cần dịch."""
from __future__ import annotations

import json
import re
from pathlib import Path

from db import load_glossary, save_glossary as save

ROOT = Path(__file__).resolve().parent
GLOBAL_FILE = ROOT / "glossary.json"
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
    return {"global": global_terms(), **load_glossary(pdf_hash)}


def sample(blocks: list[str]) -> str:
    """Ưu tiên tiêu đề và tóm tắt, sau đó lấy mẫu ở giữa tài liệu."""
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
    # Một số model trả JSON trong khối mã Markdown.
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
    """Ưu tiên từ người dùng sửa, rồi đến bảng của PDF và bảng chung."""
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
