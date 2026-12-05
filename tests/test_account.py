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
    server.MEMORY_CONSENTS.clear()
    test_client = TestClient(server.app)
    test_client.private_key = private_key
    return test_client


def auth(client, sub):
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "iat": now, "exp": now + 300}
    token = jwt.encode(claims, client.private_key, algorithm="RS256")
    return {"Authorization": f"Bearer {token}"}


def test_consent_requires_auth(client):
    assert client.get("/api/consent").status_code == 401
    assert client.delete("/api/account").status_code == 401


def test_consent_flow(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")

    assert client.get("/api/consent", headers=a).json()["accepted"] is False

    assert client.post("/api/consent", json={"version": "old"}, headers=a).status_code == 400
    assert client.post("/api/consent", json={"version": server.CONSENT_VERSION}, headers=a).status_code == 200

    assert client.get("/api/consent", headers=a).json()["accepted"] is True
    assert client.get("/api/consent", headers=b).json()["accepted"] is False


def test_changed_consent_version_requires_reaccept(client, monkeypatch):
    a = auth(client, "user_a")
    client.post("/api/consent", json={"version": server.CONSENT_VERSION}, headers=a)

    monkeypatch.setattr(server, "CONSENT_VERSION", "next-version")
    assert client.get("/api/consent", headers=a).json()["accepted"] is False


def test_stats_counts_only_own_reports(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")

    assert client.get("/api/stats").status_code == 401
    assert client.get("/api/stats", headers=a).json() == {"reports_saved": 0}

    client.post("/api/save-report", json=REPORT, headers=a)
    client.post("/api/save-report", json=REPORT, headers=a)
    client.post("/api/save-report", json=REPORT, headers=b)

    assert client.get("/api/stats", headers=a).json() == {"reports_saved": 2}
    assert client.get("/api/stats", headers=b).json() == {"reports_saved": 1}


def test_delete_account_removes_only_own_data(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")

    client.post("/api/save-report", json=REPORT, headers=a)
    client.post("/api/save-report", json=REPORT, headers=a)
    client.post("/api/save-report", json=REPORT, headers=b)
    client.post("/api/consent", json={"version": server.CONSENT_VERSION}, headers=a)

    assert client.delete("/api/account", headers=a).status_code == 200

    assert client.get("/api/reports", headers=a).json() == []
    assert client.get("/api/consent", headers=a).json()["accepted"] is False
    assert len(client.get("/api/reports", headers=b).json()) == 1
