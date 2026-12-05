import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

import server

ISSUER = "https://test.clerk.accounts.dev"

REPORT = {
    "report_type": "blood_test",
    "title": "CBC",
    "summary": "ok",
    "parameters": [],
    "health_tips": [],
    "overall_status": "good",
}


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
    test_client = TestClient(server.app)
    test_client.private_key = private_key
    return test_client


def auth(client, sub, **overrides):
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "iat": now, "exp": now + 300}
    claims.update(overrides)
    token = jwt.encode(claims, client.private_key, algorithm="RS256")
    return {"Authorization": f"Bearer {token}"}


def test_requires_token(client):
    assert client.get("/api/reports").status_code == 401


def test_rejects_expired_token(client):
    now = int(time.time())
    headers = auth(client, "user_a", iat=now - 600, exp=now - 300)
    assert client.get("/api/reports", headers=headers).status_code == 401


def test_rejects_wrong_issuer(client):
    headers = auth(client, "user_a", iss="https://evil.example.com")
    assert client.get("/api/reports", headers=headers).status_code == 401


def test_reports_are_isolated_per_user(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")

    saved = client.post("/api/save-report", json=REPORT, headers=a)
    assert saved.status_code == 200
    report_id = saved.json()["id"]

    assert len(client.get("/api/reports", headers=a).json()) == 1
    assert client.get("/api/reports", headers=b).json() == []
    assert client.get(f"/api/reports/{report_id}", headers=b).status_code == 404
    assert client.delete(f"/api/reports/{report_id}", headers=b).status_code == 404

    assert client.delete(f"/api/reports/{report_id}", headers=a).status_code == 200
    assert client.get("/api/reports", headers=a).json() == []
