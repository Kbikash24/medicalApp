import asyncio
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


class BrokenCollection:
    async def insert_one(self, *args, **kwargs):
        raise RuntimeError("database is down")

    def find(self, *args, **kwargs):
        raise RuntimeError("database is down")

    async def delete_one(self, *args, **kwargs):
        raise RuntimeError("database is down")


class BrokenDb:
    name = "broken"
    reports = BrokenCollection()
    prescriptions = BrokenCollection()
    consents = BrokenCollection()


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
    server.MEMORY_REPORTS.clear()

    test_client = TestClient(server.app)
    now = int(time.time())
    token = jwt.encode(
        {"sub": "user_a", "iss": ISSUER, "iat": now, "exp": now + 300},
        private_key,
        algorithm="RS256",
    )
    test_client.headers = {"Authorization": f"Bearer {token}"}
    return test_client


def test_no_database_is_fine_when_not_required():
    assert server.connect_database(None, None, required=False) == (None, None)


def test_missing_url_stops_startup_when_database_required():
    with pytest.raises(RuntimeError, match="MONGO_URL"):
        server.connect_database(None, "medi", required=True)


def test_missing_db_name_stops_startup_when_database_required():
    with pytest.raises(RuntimeError, match="DB_NAME"):
        server.connect_database("mongodb://localhost:27017", None, required=True)


class ServerSelectionTimeoutError(Exception):
    pass


class ConfigurationError(Exception):
    pass


@pytest.mark.parametrize(
    "error, expected",
    [
        (RuntimeError("bad auth : authentication failed"), "username or password"),
        (ServerSelectionTimeoutError("timed out"), "Network Access"),
        (ConfigurationError("The DNS query name does not exist"), "could not be resolved"),
        (RuntimeError("something else entirely"), "Unexpected"),
    ],
)
def test_database_errors_get_a_plain_explanation(error, expected):
    hint = server.describe_database_error(error)
    assert expected in hint
    assert "mongodb" not in hint.lower().replace("mongo_url", "")  # never echoes a connection string


def test_malformed_url_explains_itself_at_startup():
    # A value pasted with surrounding quotes is a common mistake in hosting dashboards
    quoted = '"mongodb+srv://user:secret@host.example.net/"'
    with pytest.raises(RuntimeError, match="malformed") as error:
        server.connect_database(quoted, "medi", required=True)
    assert "secret" not in str(error.value)  # credentials are never echoed


def test_valid_url_returns_a_database_handle():
    mongo_client, database = server.connect_database("mongodb://localhost:27017", "medi", required=True)
    assert database.name == "medi"
    mongo_client.close()


def test_failed_save_is_an_error_not_a_silent_memory_copy(client, monkeypatch):
    monkeypatch.setattr(server, "USE_MONGODB", True)
    monkeypatch.setattr(server, "db", BrokenDb())

    assert client.post("/api/save-report", json=REPORT).status_code == 500
    assert server.MEMORY_REPORTS == []


def test_failed_load_and_delete_are_errors(client, monkeypatch):
    monkeypatch.setattr(server, "USE_MONGODB", True)
    monkeypatch.setattr(server, "db", BrokenDb())

    assert client.get("/api/reports").status_code == 500
    assert client.delete("/api/reports/some-id").status_code == 500


def test_a_hung_database_cannot_block_startup_forever(monkeypatch):
    class HangingClient:
        class admin:
            @staticmethod
            async def command(*args, **kwargs):
                await asyncio.sleep(30)

    monkeypatch.setattr(server, "USE_MONGODB", True)
    monkeypatch.setattr(server, "client", HangingClient())
    monkeypatch.setattr(server, "db", BrokenDb())
    monkeypatch.setattr(server, "STARTUP_DB_TIMEOUT", 0.1)

    monkeypatch.setattr(server, "REQUIRE_DATABASE", True)
    with pytest.raises(asyncio.TimeoutError):
        asyncio.run(server.startup_db())

    assert "did not answer" in server.describe_database_error(asyncio.TimeoutError())


def test_startup_fails_fast_when_database_is_required_but_down(monkeypatch):
    class DownClient:
        class admin:
            @staticmethod
            async def command(*args, **kwargs):
                raise RuntimeError("cannot reach cluster")

    monkeypatch.setattr(server, "USE_MONGODB", True)
    monkeypatch.setattr(server, "client", DownClient())
    monkeypatch.setattr(server, "db", BrokenDb())

    monkeypatch.setattr(server, "REQUIRE_DATABASE", True)
    with pytest.raises(RuntimeError):
        asyncio.run(server.startup_db())

    monkeypatch.setattr(server, "REQUIRE_DATABASE", False)
    asyncio.run(server.startup_db())  # logs the problem but lets dev servers start
