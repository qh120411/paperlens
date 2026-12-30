"""Đường dẫn dự án và cấu hình kết nối dịch vụ AI."""

import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def config() -> dict[str, str]:
    base = os.getenv("TRANSLATION_BASE_URL", "").strip()
    return {
        "base": base.rstrip("/") if base else "https://generativelanguage.googleapis.com/v1beta/openai",
        "key": os.getenv("TRANSLATION_API_KEY", "").strip(),
        "model": os.getenv("TRANSLATION_MODEL", "").strip(),
    }


def configured(settings: dict[str, str]) -> bool:
    try:
        url = httpx.URL(settings["base"])
    except httpx.InvalidURL:
        return False
    if url.scheme not in ("http", "https") or not url.host or url.query or url.fragment:
        return False
    if url.path.rstrip("/").endswith("/chat/completions"):
        return False
    requires_key = url.host == "generativelanguage.googleapis.com"
    return bool(settings["model"] and (settings["key"] or not requires_key))
