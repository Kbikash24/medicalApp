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

PRESCRIPTION = {
    "title": "Prescription from Dr. Sharma",
    "summary": "",
    "medicines": [
        {
            "name": "Paracetamol",
            "dosage": "500 mg",
            "frequency": "Three times a day",
            "duration": "5 days",
            "timing": "After food",
            "instructions": "",
        },
        {"name": "Cetirizine", "dosage": "10 mg", "frequency": "At bedtime", "duration": ""},
        {"name": "Pantoprazole", "frequency": "SOS"},
    ],
    "general_instructions": [],
    "warnings": [],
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
    for store in (
        server.MEMORY_REPORTS,
        server.MEMORY_CONSENTS,
        server.MEMORY_PRESCRIPTIONS,
        server.MEMORY_MEDICATIONS,
        server.MEMORY_DOSES,
    ):
        store.clear()

    test_client = TestClient(server.app)
    test_client.private_key = private_key
    return test_client


def auth(client, sub):
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "iat": now, "exp": now + 300}
    token = jwt.encode(claims, client.private_key, algorithm="RS256")
    return {"Authorization": f"Bearer {token}"}


def test_requires_auth(client):
    assert client.get("/api/medications").status_code == 401
    assert client.post("/api/medications", json={"name": "X"}).status_code == 401
    assert client.get("/api/doses?date=2026-12-01").status_code == 401


def test_create_with_duration_sets_end_date(client):
    a = auth(client, "user_a")
    response = client.post(
        "/api/medications",
        json={"name": "  Amoxicillin ", "dosage": "250 mg", "times": ["20:00", "08:00", "08:00"],
              "start_date": "2026-12-01", "duration_days": 7},
        headers=a,
    )
    assert response.status_code == 200
    med = response.json()
    assert med["name"] == "Amoxicillin"
    assert med["times"] == ["08:00", "20:00"]  # sorted, deduplicated
    assert med["end_date"] == "2026-12-07"
    assert "user_id" not in med


@pytest.mark.parametrize(
    "body",
    [
        {"name": ""},
        {"name": "X", "times": ["8am"]},
        {"name": "X", "times": ["25:00"]},
        {"name": "X", "start_date": "tomorrow"},
        {"name": "X", "duration_days": 0},
    ],
)
def test_invalid_input_is_rejected(client, body):
    response = client.post("/api/medications", json=body, headers=auth(client, "user_a"))
    assert response.status_code == 422


def test_end_before_start_is_rejected(client):
    response = client.post(
        "/api/medications",
        json={"name": "X", "start_date": "2026-12-05", "end_date": "2026-12-01"},
        headers=auth(client, "user_a"),
    )
    assert response.status_code == 400


def test_medications_are_private(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")
    med_id = client.post("/api/medications", json={"name": "Aspirin"}, headers=a).json()["id"]

    assert len(client.get("/api/medications", headers=a).json()) == 1
    assert client.get("/api/medications", headers=b).json() == []
    assert client.patch(f"/api/medications/{med_id}", json={"active": False}, headers=b).status_code == 404
    assert client.delete(f"/api/medications/{med_id}", headers=b).status_code == 404
    assert client.put(
        f"/api/medications/{med_id}/doses", json={"date": "2026-12-01", "time": "08:00"}, headers=b
    ).status_code == 404


def test_update_and_clear_end_date(client):
    a = auth(client, "user_a")
    med = client.post(
        "/api/medications",
        json={"name": "Aspirin", "start_date": "2026-12-01", "end_date": "2026-12-10"},
        headers=a,
    ).json()

    updated = client.patch(
        f"/api/medications/{med['id']}",
        json={"times": ["09:00"], "end_date": None, "active": False, "name": None},
        headers=a,
    ).json()
    assert updated["times"] == ["09:00"]
    assert updated["end_date"] is None
    assert updated["active"] is False
    assert updated["name"] == "Aspirin"  # null name is ignored

    too_early = client.patch(f"/api/medications/{med['id']}", json={"end_date": "2026-11-01"}, headers=a)
    assert too_early.status_code == 400


def save_prescription(client, headers):
    return client.post("/api/save-prescription", json=PRESCRIPTION, headers=headers).json()["id"]


def test_import_from_prescription(client):
    a = auth(client, "user_a")
    prescription_id = save_prescription(client, a)

    response = client.post(
        f"/api/medications/from-prescription/{prescription_id}",
        json={"start_date": "2026-12-01"},
        headers=a,
    )
    assert response.status_code == 200
    created = {m["name"]: m for m in response.json()}
    assert set(created) == {"Paracetamol", "Cetirizine", "Pantoprazole"}

    paracetamol = created["Paracetamol"]
    assert paracetamol["times"] == ["08:00", "14:00", "20:00"]
    assert paracetamol["end_date"] == "2026-12-05"
    assert paracetamol["instructions"] == "After food"
    assert paracetamol["source_prescription_id"] == prescription_id

    assert created["Cetirizine"]["times"] == ["22:00"]
    assert created["Cetirizine"]["end_date"] is None
    assert created["Pantoprazole"]["times"] == []  # as needed

    again = client.post(f"/api/medications/from-prescription/{prescription_id}", json={}, headers=a)
    assert again.json() == []
    assert len(client.get("/api/medications", headers=a).json()) == 3


def test_import_needs_own_prescription(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")
    prescription_id = save_prescription(client, a)

    assert client.post(f"/api/medications/from-prescription/{prescription_id}", json={}, headers=b).status_code == 404
    assert client.post("/api/medications/from-prescription/nope", json={}, headers=a).status_code == 404


def test_dose_tracking(client):
    a = auth(client, "user_a")
    med_id = client.post("/api/medications", json={"name": "Aspirin", "times": ["08:00", "20:00"]}, headers=a).json()["id"]
    url = f"/api/medications/{med_id}/doses"

    assert client.put(url, json={"date": "2026-12-01", "time": "08:00"}, headers=a).status_code == 200
    client.put(url, json={"date": "2026-12-01", "time": "08:00"}, headers=a)  # marking twice is harmless
    client.put(url, json={"date": "2026-12-01", "time": "20:00"}, headers=a)
    client.put(url, json={"date": "2026-12-02", "time": "08:00"}, headers=a)

    day = client.get("/api/doses?date=2026-12-01", headers=a).json()
    assert sorted(d["time"] for d in day) == ["08:00", "20:00"]
    assert client.get("/api/doses?date=2026-12-01", headers=auth(client, "user_b")).json() == []

    client.put(url, json={"date": "2026-12-01", "time": "08:00", "taken": False}, headers=a)
    assert [d["time"] for d in client.get("/api/doses?date=2026-12-01", headers=a).json()] == ["20:00"]

    assert client.put(url, json={"date": "bad", "time": "08:00"}, headers=a).status_code == 422
    assert client.get("/api/doses?date=bad", headers=a).status_code == 400


def test_delete_removes_dose_history(client):
    a = auth(client, "user_a")
    med_id = client.post("/api/medications", json={"name": "Aspirin"}, headers=a).json()["id"]
    client.put(f"/api/medications/{med_id}/doses", json={"date": "2026-12-01", "time": "08:00"}, headers=a)

    assert client.delete(f"/api/medications/{med_id}", headers=a).status_code == 200
    assert client.get("/api/medications", headers=a).json() == []
    assert client.get("/api/doses?date=2026-12-01", headers=a).json() == []
    assert client.delete(f"/api/medications/{med_id}", headers=a).status_code == 404


def test_stats_count_only_current_medicines(client):
    a = auth(client, "user_a")
    client.post("/api/medications", json={"name": "Current", "start_date": "2026-12-01", "end_date": "2026-12-10"}, headers=a)
    client.post("/api/medications", json={"name": "Open ended", "start_date": "2026-11-01"}, headers=a)
    client.post("/api/medications", json={"name": "Ended", "start_date": "2026-11-01", "end_date": "2026-11-30"}, headers=a)
    client.post("/api/medications", json={"name": "Future", "start_date": "2026-12-20"}, headers=a)
    stopped = client.post("/api/medications", json={"name": "Stopped", "start_date": "2026-11-01"}, headers=a).json()
    client.patch(f"/api/medications/{stopped['id']}", json={"active": False}, headers=a)

    stats = client.get("/api/stats?date=2026-12-05", headers=a).json()
    assert stats["active_medicines"] == 2
    assert client.get("/api/stats?date=nope", headers=a).status_code == 400


def test_account_deletion_removes_medications(client):
    a = auth(client, "user_a")
    b = auth(client, "user_b")
    med_id = client.post("/api/medications", json={"name": "Aspirin"}, headers=a).json()["id"]
    client.put(f"/api/medications/{med_id}/doses", json={"date": "2026-12-01", "time": "08:00"}, headers=a)
    client.post("/api/medications", json={"name": "Other"}, headers=b)

    assert client.delete("/api/account", headers=a).status_code == 200
    assert client.get("/api/medications", headers=a).json() == []
    assert client.get("/api/doses?date=2026-12-01", headers=a).json() == []
    assert len(client.get("/api/medications", headers=b).json()) == 1
