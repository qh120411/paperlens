"""Lưu bản dịch và thuật ngữ trong SQLite theo mã SHA-256 của PDF."""
from __future__ import annotations

import json
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

DATABASE = Path(__file__).resolve().parent / "paperlens.sqlite3"


@contextmanager
def connection():
    """Tạo bảng còn thiếu, xác nhận khi thành công và hoàn tác khi có lỗi."""
    with closing(sqlite3.connect(DATABASE)) as conn, conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS glossaries (
            pdf_hash TEXT PRIMARY KEY,
            generated TEXT,
            overrides TEXT NOT NULL DEFAULT '{}'
        )""")
        conn.execute("""CREATE TABLE IF NOT EXISTS translations (
            pdf_hash TEXT NOT NULL,
            block_id TEXT NOT NULL,
            translation TEXT NOT NULL,
            PRIMARY KEY (pdf_hash, block_id)
        )""")
        yield conn


def load_translations(pdf_hash: str) -> dict[str, str]:
    if not DATABASE.exists():
        return {}
    with connection() as conn:
        return dict(conn.execute(
            "SELECT block_id, translation FROM translations WHERE pdf_hash = ?", (pdf_hash,)
        ))


def save_translation(pdf_hash: str, block_id: str, translation: str) -> None:
    with connection() as conn:
        conn.execute(
            """INSERT INTO translations (pdf_hash, block_id, translation) VALUES (?, ?, ?)
               ON CONFLICT (pdf_hash, block_id) DO UPDATE SET translation = excluded.translation""",
            (pdf_hash, block_id, translation),
        )


def load_glossary(pdf_hash: str) -> dict:
    row = None
    if DATABASE.exists():
        with connection() as conn:
            row = conn.execute(
                "SELECT generated, overrides FROM glossaries WHERE pdf_hash = ?", (pdf_hash,)
            ).fetchone()
    if row is None:
        return {"generated": None, "overrides": {}}
    return {
        "generated": json.loads(row[0]) if row[0] else None,
        "overrides": json.loads(row[1]),
    }


def save_glossary(pdf_hash: str, *, generated: dict | None = None, overrides: dict | None = None) -> None:
    # Ghi từng cột để kết quả AI về muộn vẫn giữ được phần người dùng vừa sửa.
    with connection() as conn:
        conn.execute("INSERT OR IGNORE INTO glossaries (pdf_hash) VALUES (?)", (pdf_hash,))
        if generated is not None:
            conn.execute(
                "UPDATE glossaries SET generated = ? WHERE pdf_hash = ?",
                (json.dumps(generated, ensure_ascii=False), pdf_hash),
            )
        if overrides is not None:
            conn.execute(
                "UPDATE glossaries SET overrides = ? WHERE pdf_hash = ?",
                (json.dumps(overrides, ensure_ascii=False), pdf_hash),
            )
