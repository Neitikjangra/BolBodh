"""Reusable HTTP connections for hosted model providers."""

from __future__ import annotations

import atexit
from functools import lru_cache

import httpx


@lru_cache(maxsize=4)
def get_http_client(timeout_seconds: int) -> httpx.Client:
    """Reuse a thread-safe connection pool across provider requests."""
    client = httpx.Client(timeout=timeout_seconds)
    atexit.register(client.close)
    return client
