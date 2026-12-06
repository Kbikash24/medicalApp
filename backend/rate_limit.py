"""Small in-memory sliding-window rate limiter.

State lives in one process, which matches a single Render instance. It resets on restart and is
not shared between instances; move it to Redis if the backend is ever scaled out.
"""
import math
import time
from collections import deque
from typing import Callable, Deque, Dict, Iterable


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float, clock: Callable[[], float] = time.monotonic):
        self.limit = limit
        self.window = window_seconds
        self._clock = clock
        self._hits: Dict[str, Deque[float]] = {}

    def _prune(self, key: str, now: float) -> Deque[float]:
        hits = self._hits.get(key)
        if hits is None:
            return deque()
        while hits and now - hits[0] >= self.window:
            hits.popleft()
        if not hits:
            del self._hits[key]
            return deque()
        return hits

    def retry_after(self, key: str) -> int:
        """Whole seconds until another request is allowed, or 0 if one is allowed now."""
        now = self._clock()
        hits = self._prune(key, now)
        if len(hits) < self.limit:
            return 0
        return max(1, math.ceil(hits[0] + self.window - now))

    def record(self, key: str) -> None:
        self._hits.setdefault(key, deque()).append(self._clock())

    def reset(self) -> None:
        self._hits.clear()


def acquire_all(limiters: Iterable[SlidingWindowLimiter], key: str) -> int:
    """Count one request against every limiter, unless any of them says wait.

    Returns 0 when allowed (the request is recorded), otherwise the longest wait in seconds.
    A blocked request is not recorded, so being refused never extends the wait.
    """
    limiters = list(limiters)
    wait = max((limiter.retry_after(key) for limiter in limiters), default=0)
    if wait == 0:
        for limiter in limiters:
            limiter.record(key)
    return wait
