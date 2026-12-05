import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

import base64
import io

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from PIL import Image

import server

ISSUER = "https://test.clerk.accounts.dev"

MODEL_OUTPUT = {
    "title": "Prescription from Dr. Sharma",
    "doctor_name": "Dr. Sharma",
    "prescription_date": "12/11/2026",
    "diagnosis": "Viral fever",
    "summary": "Fever medicine for 5 days.",
    "hindi_summary": "5 दिन बुखार की दवा।",
    "medicines": [
        {
            "name": "Paracetamol",
            "dosage": "500 mg",
            "frequency": "Three times a day",
            "duration": "5 days",
            "timing": "After food",
            "purpose": "Reduces fever and pain",
            "hindi_purpose": "बुखार और दर्द कम करती है",
            "instructions": "",
            "unclear": False,
        },
        {"name": "", "dosage": "10 mg"},  # nameless entries are dropped
        "not a dict",
    ],
    "general_instructions": ["Drink plenty of water"],
    "hindi_instructions": ["खूब पानी पिएं"],
    "warnings": [],
}


def jpeg_b64() -> str:
    buffer = io.BytesIO()
    Image.new("RGB", (80, 80), color=(255, 255, 255)).save(buffer, format="JPEG")
    return base64.b64encode(buffer.getvalue()).decode()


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
    server.MEMORY_REPORTS.clear()
    server.MEMORY_CONSENTS.clear()
    server.MEMORY_PRESCRIPTIONS.clear()

    async def fake_analysis(pages, language="english"):
        return MODEL_OUTPUT

    monkeypatch.setattr(server, "analyze_prescription", fake_analysis)

    test_client = TestClient(server.app)
    test_client.private_key = private_key
    return test_client


def auth(client, sub):
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "iat": now, "exp": now + 300}
    token = jwt.encode(claims, client.private_key, algorithm="RS256")
    return {"Authorization": f"Bearer {token}"}


def test_prescription_endpoints_require_auth(client):
    assert client.post("/api/analyze-prescription", json={"file_base64": jpeg_b64()}).status_code == 401
    assert client.get("/api/prescriptions").status_code == 401


def test_analysis_returns_clean_medicines(client):
    response = client.post(
        "/api/analyze-prescription",
        json={"file_base64": jpeg_b64()},
        headers=auth(client, "user_a"),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["doctor_name"] == "Dr. Sharma"
    assert [m["name"] for m in data["medicines"]] == ["Paracetamol"]
    assert data["medicines"][0]["frequency"] == "Three times a day"


def test_analysis_rejects_missing_or_bad_file(client):
    a = auth(client, "user_a")
    assert client.post("/api/analyze-prescription", json={}, headers=a).status_code == 400
    bad = base64.b64encode(b"not a file").decode()
    assert client.post("/api/analyze-prescription", json={"file_base64": bad}, headers=a).status_code == 415


def test_non_prescription_gives_empty_list_not_an_error(client, monkeypatch):
    async def not_a_prescription(pages, language="english"):
        return {"medicines": [], "warnings": ["This does not look like a prescription."]}

    monkeypatch.setattr(server, "analyze_prescription", not_a_prescription)
    response = client.post(
        "/api/analyze-prescription",
        json={"file_base64": jpeg_b64()},
        headers=auth(client, "user_a"),
    )
    assert response.status_code == 200
    assert response.json()["medicines"] == []
    assert response.json()["warnings"]


def test_saved_prescriptions_are_private_and_deletable(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")

    analyzed = client.post("/api/analyze-prescription", json={"file_base64": jpeg_b64()}, headers=a).json()
    saved = client.post("/api/save-prescription", json=analyzed, headers=a)
    assert saved.status_code == 200
    saved_id = saved.json()["id"]

    assert len(client.get("/api/prescriptions", headers=a).json()) == 1
    assert client.get("/api/prescriptions", headers=b).json() == []
    assert client.delete(f"/api/prescriptions/{saved_id}", headers=b).status_code == 404

    assert client.delete(f"/api/prescriptions/{saved_id}", headers=a).status_code == 200
    assert client.get("/api/prescriptions", headers=a).json() == []


def test_account_deletion_removes_prescriptions(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")
    analyzed = client.post("/api/analyze-prescription", json={"file_base64": jpeg_b64()}, headers=a).json()
    client.post("/api/save-prescription", json=analyzed, headers=a)
    client.post("/api/save-prescription", json=analyzed, headers=b)

    assert client.delete("/api/account", headers=a).status_code == 200
    assert client.get("/api/prescriptions", headers=a).json() == []
    assert len(client.get("/api/prescriptions", headers=b).json()) == 1
