import base64
import io
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from PIL import Image

import server
from rate_limit import SlidingWindowLimiter, acquire_all

ISSUER = "https://test.clerk.accounts.dev"
MB = 1024 * 1024


class Clock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


# ---- rate limiter ----------------------------------------------------------

def test_blocks_after_the_limit_and_recovers_when_the_window_passes():
    clock = Clock()
    limiter = SlidingWindowLimiter(3, 60, clock)

    assert [acquire_all([limiter], "u") for _ in range(3)] == [0, 0, 0]
    assert acquire_all([limiter], "u") == 60

    clock.now = 59
    assert acquire_all([limiter], "u") == 1
    clock.now = 60
    assert acquire_all([limiter], "u") == 0


def test_each_user_has_their_own_budget():
    limiter = SlidingWindowLimiter(1, 60, Clock())
    assert acquire_all([limiter], "a") == 0
    assert acquire_all([limiter], "a") > 0
    assert acquire_all([limiter], "b") == 0


def test_longest_wait_wins_and_a_refused_request_is_not_counted():
    clock = Clock()
    short = SlidingWindowLimiter(1, 10, clock)
    long = SlidingWindowLimiter(5, 100, clock)

    assert acquire_all([short, long], "u") == 0
    assert acquire_all([short, long], "u") == 10  # blocked by the short window
    assert len(long._hits["u"]) == 1  # the refused attempt did not use up the long budget


def test_idle_users_are_forgotten():
    clock = Clock()
    limiter = SlidingWindowLimiter(1, 10, clock)
    acquire_all([limiter], "u")
    clock.now = 11
    assert limiter.retry_after("u") == 0
    assert "u" not in limiter._hits


# ---- CORS configuration ----------------------------------------------------

def test_cors_origins_parsing():
    assert server.parse_cors_origins(None) == ["http://localhost:8081", "http://localhost:19006"]
    assert server.parse_cors_origins("https://a.com, https://b.com/ ,*") == ["https://a.com", "https://b.com"]
    assert server.parse_cors_origins("") == []


# ---- HTTP behaviour --------------------------------------------------------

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

    async def fake_report(pages, language="english"):
        return {"title": "Test", "parameters": []}

    async def fake_prescription(pages, language="english"):
        return {"title": "Rx", "medicines": []}

    monkeypatch.setattr(server, "analyze_medical_report", fake_report)
    monkeypatch.setattr(server, "analyze_prescription", fake_prescription)

    test_client = TestClient(server.app)
    test_client.private_key = private_key
    return test_client


def auth(client, sub="user_a"):
    now = int(time.time())
    claims = {"sub": sub, "iss": ISSUER, "iat": now, "exp": now + 300}
    token = jwt.encode(claims, client.private_key, algorithm="RS256")
    return {"Authorization": f"Bearer {token}"}


def jpeg_bytes(padding: int = 0) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (60, 60), color=(255, 255, 255)).save(buffer, format="JPEG")
    return buffer.getvalue() + b"0" * padding


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def test_scans_are_limited_per_user_across_both_endpoints(client, monkeypatch):
    monkeypatch.setattr(server, "analysis_limiters", [SlidingWindowLimiter(2, 600)])
    a = auth(client, "user_a")
    body = {"file_base64": b64(jpeg_bytes())}

    assert client.post("/api/analyze-report", json=body, headers=a).status_code == 200
    assert client.post("/api/analyze-prescription", json=body, headers=a).status_code == 200

    blocked = client.post("/api/analyze-report", json=body, headers=a)
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0
    assert "try again" in blocked.json()["detail"].lower()

    assert client.post("/api/analyze-report", json=body, headers=auth(client, "user_b")).status_code == 200
    assert client.get("/api/reports", headers=a).status_code == 200  # other endpoints are unaffected


def test_overall_request_rate_is_limited(client, monkeypatch):
    monkeypatch.setattr(server, "general_limiter", SlidingWindowLimiter(3, 60))
    a = auth(client)

    assert [client.get("/api/reports", headers=a).status_code for _ in range(3)] == [200, 200, 200]
    blocked = client.get("/api/reports", headers=a)
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_oversized_json_bodies_are_rejected_before_parsing(client):
    big = b"x" * (2 * MB)
    response = client.post(
        "/api/save-report", content=big, headers={**auth(client), "Content-Type": "application/json"}
    )
    assert response.status_code == 413
    assert "too large" in response.json()["detail"].lower()


def test_chunked_uploads_without_a_content_length_are_also_limited(client):
    def chunks():
        for _ in range(3):
            yield b"x" * (600 * 1024)

    response = client.post(
        "/api/save-report", content=chunks(), headers={**auth(client), "Content-Type": "application/json"}
    )
    assert response.status_code == 413


def test_uploads_get_a_larger_budget_but_still_a_ceiling(client):
    ok = client.post(
        "/api/analyze-report",
        json={"file_base64": b64(jpeg_bytes(padding=int(1.5 * MB)))},  # ~2 MB body: over the default, under the upload limit
        headers=auth(client),
    )
    assert ok.status_code == 200

    too_big = client.post(
        "/api/analyze-report",
        content=b"x" * (server.UPLOAD_BODY_LIMIT + MB),
        headers={**auth(client), "Content-Type": "application/json"},
    )
    assert too_big.status_code == 413


def test_cors_allows_only_listed_origins_and_no_credentials(client):
    allowed = client.options(
        "/api/reports",
        headers={"Origin": "http://localhost:8081", "Access-Control-Request-Method": "GET"},
    )
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:8081"
    assert "access-control-allow-credentials" not in allowed.headers

    evil = client.options(
        "/api/reports",
        headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in evil.headers


def test_error_responses_still_carry_cors_headers(client):
    response = client.post(
        "/api/save-report",
        content=b"x" * (2 * MB),
        headers={**auth(client), "Origin": "http://localhost:8081", "Content-Type": "application/json"},
    )
    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://localhost:8081"
