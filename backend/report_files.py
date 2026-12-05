"""Turn an uploaded report (image or PDF) into the page images sent to the vision model."""
import base64
import binascii
import io
from typing import List, Optional, Tuple

import pypdfium2 as pdfium

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_PDF_PAGES = 5
MAX_PAGE_SIDE_PX = 2000


class ReportFileError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def detect_mime(data: bytes) -> Optional[str]:
    """Identify the file from its leading bytes; the client-declared type is not trusted."""
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def decode_upload(b64: str) -> Tuple[bytes, str]:
    """Return the raw bytes and the cleaned base64 text."""
    if b64.startswith("data:"):
        b64 = b64.partition(",")[2]
    b64 = "".join(b64.split())

    if not b64:
        raise ReportFileError(400, "No file provided")
    if len(b64) > MAX_UPLOAD_BYTES * 4 // 3 + 8:
        raise ReportFileError(413, "File is too large (maximum 15 MB)")

    try:
        return base64.b64decode(b64, validate=True), b64
    except (binascii.Error, ValueError):
        raise ReportFileError(400, "Invalid file data")


def render_pdf_pages(data: bytes) -> List[bytes]:
    """Render up to MAX_PDF_PAGES pages as JPEG bytes."""
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError:
        raise ReportFileError(400, "Could not read this PDF. It may be corrupted or password-protected.")

    try:
        total = len(pdf)
        if total == 0:
            raise ReportFileError(400, "This PDF has no pages")

        pages = []
        for index in range(min(total, MAX_PDF_PAGES)):
            page = pdf[index]
            try:
                width, height = page.get_size()
                scale = min(2.0, MAX_PAGE_SIDE_PX / max(width, height))
                image = page.render(scale=scale).to_pil().convert("RGB")
            finally:
                page.close()

            buffer = io.BytesIO()
            image.save(buffer, format="JPEG", quality=85)
            pages.append(buffer.getvalue())
        return pages
    finally:
        pdf.close()


def prepare_pages(b64: str) -> List[Tuple[str, str]]:
    """Return (base64, mime_type) for each page image to analyse."""
    data, clean_b64 = decode_upload(b64)
    mime = detect_mime(data)

    if mime is None:
        raise ReportFileError(415, "Unsupported file. Please upload a JPEG, PNG or WebP image, or a PDF.")
    if mime == "application/pdf":
        return [(base64.b64encode(page).decode(), "image/jpeg") for page in render_pdf_pages(data)]
    return [(clean_b64, mime)]
