import base64
import io
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from PIL import Image

import report_files
import server

ISSUER = "https://test.clerk.accounts.dev"


def make_pdf(pages: int) -> bytes:
    images = [Image.new("RGB", (600, 800), color=(240, 240, 240)) for _ in range(pages)]
    buffer = io.BytesIO()
    images[0].save(buffer, format="PDF", save_all=True, append_images=images[1:])
    return buffer.getvalue()


def make_jpeg() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (100, 100), color=(255, 0, 0)).save(buffer, format="JPEG")
    return buffer.getvalue()


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


class FakeJWKS:
    def __init__(self, private_key):
        self._public_key = private_key.public_key()

    def get_signing_key_from_jwt(self, token):
        class Key:
            pass

        key = Key()
        key.key = self._public_key
        return key


@pytest.fixture
def client(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(server, "CLERK_ISSUER", ISSUER)
    monkeypatch.setattr(server, "_jwks_client", FakeJWKS(private_key))
    monkeypatch.setattr(server, "USE_MONGODB", False)

    received = {}

    async def fake_analysis(pages, language="english"):
        received["pages"] = pages
        return {"title": "Test report", "parameters": []}

    monkeypatch.setattr(server, "analyze_medical_report", fake_analysis)

    test_client = TestClient(server.app)
    test_client.received = received
    now = int(time.time())
    token = jwt.encode(
        {"sub": "user_a", "iss": ISSUER, "iat": now, "exp": now + 300},
        private_key,
        algorithm="RS256",
    )
    test_client.headers = {"Authorization": f"Bearer {token}"}
    return test_client


def test_pdf_pages_become_jpegs():
    pages = report_files.prepare_pages(b64(make_pdf(3)))
    assert len(pages) == 3
    assert all(mime == "image/jpeg" for _, mime in pages)
    assert base64.b64decode(pages[0][0]).startswith(b"\xff\xd8\xff")


def test_pdf_page_count_is_capped():
    pages = report_files.prepare_pages(b64(make_pdf(report_files.MAX_PDF_PAGES + 2)))
    assert len(pages) == report_files.MAX_PDF_PAGES


def test_image_passes_through_with_real_type():
    [(data, mime)] = report_files.prepare_pages(b64(make_jpeg()))
    assert mime == "image/jpeg"
    assert base64.b64decode(data) == make_jpeg()


def test_data_uri_prefix_is_accepted():
    pages = report_files.prepare_pages("data:application/pdf;base64," + b64(make_pdf(1)))
    assert len(pages) == 1


@pytest.mark.parametrize(
    "payload, status",
    [
        (b64(b"this is not a report"), 415),
        (b64(b"%PDF-1.4 definitely broken"), 400),
        ("not base64 at all!!", 400),
        ("", 400),
    ],
)
def test_bad_files_are_rejected(payload, status):
    with pytest.raises(report_files.ReportFileError) as error:
        report_files.prepare_pages(payload)
    assert error.value.status_code == status


def test_oversized_upload_is_rejected():
    too_big = "A" * (report_files.MAX_UPLOAD_BYTES * 4 // 3 + 100)
    with pytest.raises(report_files.ReportFileError) as error:
        report_files.prepare_pages(too_big)
    assert error.value.status_code == 413


def test_endpoint_analyzes_pdf(client):
    response = client.post("/api/analyze-report", json={"file_base64": b64(make_pdf(2))})
    assert response.status_code == 200
    assert len(client.received["pages"]) == 2


def test_endpoint_still_accepts_legacy_image_field(client):
    response = client.post("/api/analyze-report", json={"image_base64": b64(make_jpeg())})
    assert response.status_code == 200
    assert client.received["pages"][0][1] == "image/jpeg"


def test_endpoint_reports_unsupported_file(client):
    response = client.post("/api/analyze-report", json={"file_base64": b64(b"hello")})
    assert response.status_code == 415
    assert client.post("/api/analyze-report", json={}).status_code == 400
