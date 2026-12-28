"""Simple in-process, per-user sliding-window rate limiter.

This is intentionally dependency-free and sufficient for a single-instance
free-tier deployment. For multi-instance deployments, replace with a Redis or
Upstash-backed limiter via the same ``check`` interface.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

from backend.core.config import settings
from backend.core.exceptions import RateLimitError


class InMemoryRateLimiter:
    """Fixed-window counter keyed by an opaque identifier (the user id)."""

    def __init__(self, limit_per_minute: int | None = None) -> None:
        # An explicit value wins (including 0, which disables limiting); only
        # fall back to the configured quota when nothing was supplied.
        if limit_per_minute is None:
            self._limit = settings.rate_limit_per_minute
        else:
            self._limit = limit_per_minute
        self._window_seconds = 60.0
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        """Raise ``RateLimitError`` if ``key`` exceeded its quota."""
        if self._limit <= 0:
            return  # limiting disabled

        now = time.monotonic()
        with self._lock:
            bucket = self._hits[key]
            # Drop timestamps outside the current window.
            while bucket and now - bucket[0] > self._window_seconds:
                bucket.popleft()
            if len(bucket) >= self._limit:
                retry_after = int(self._window_seconds - (now - bucket[0])) + 1
                raise RateLimitError(
                    f"Rate limit exceeded. Try again in {retry_after}s."
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = InMemoryRateLimiter()
