import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Every test starts with empty rate-limit counters, since users like 'user_a' repeat across tests."""
    import server

    server.reset_rate_limits()
    yield
    server.reset_rate_limits()
