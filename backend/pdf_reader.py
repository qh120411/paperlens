"""Đọc PDF thành các khối văn bản và dựng ảnh trang cho trình duyệt."""

import fitz
from fastapi import HTTPException

MAX_PAGES = 100


def extract_pages(raw: bytes) -> tuple[list[dict], dict[str, dict]]:
    """Trả về danh sách trang để hiển thị và bảng tra đoạn theo ID để dịch."""
    try:
        pdf = fitz.open(stream=raw, filetype="pdf")
    except Exception as exc:
        raise HTTPException(422, "Không thể đọc PDF này.") from exc
    try:
        if pdf.needs_pass:
            raise HTTPException(422, "PDF được bảo vệ bằng mật khẩu.")
        if not 1 <= len(pdf) <= MAX_PAGES:
            raise HTTPException(413, f"PDF cần có từ 1 đến {MAX_PAGES} trang.")
        pages, all_blocks = [], {}
        for number, page in enumerate(pdf, start=1):
            # Thứ tự trích xuất quyết định ID đoạn dùng trong SQLite.
            blocks = []
            for item in page.get_text("blocks"):
                x0, y0, x1, y1, source, _, kind = item
                source = source.strip()
                if kind != 0 or not source or x1 <= x0 or y1 <= y0:
                    continue
                block_id = f"{number}-{len(blocks) + 1}"
                block = {
                    "id": block_id,
                    "page": number,
                    "text": source,
                    "rect": [
                        max(0, x0 / page.rect.width), max(0, y0 / page.rect.height),
                        min(1, x1 / page.rect.width), min(1, y1 / page.rect.height),
                    ],
                }
                blocks.append(block)
                all_blocks[block_id] = block
            pages.append({
                "number": number,
                "width": page.rect.width,
                "height": page.rect.height,
                "blocks": blocks,
            })
    finally:
        pdf.close()
    return pages, all_blocks


def render_page_png(raw: bytes, number: int) -> bytes:
    with fitz.open(stream=raw, filetype="pdf") as pdf:
        if not 1 <= number <= len(pdf):
            raise HTTPException(404, "Không tìm thấy trang.")
        page = pdf[number - 1]
        zoom = min(2.1, 1800 / max(page.rect.width, page.rect.height))
        pixmap = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
        return pixmap.tobytes("png")
