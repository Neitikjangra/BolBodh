"""Tests for the in-process, per-user sliding-window rate limiter."""

from __future__ import annotations

import pytest

from backend.core.exceptions import RateLimitError
from backend.core.rate_limit import InMemoryRateLimiter


def test_allows_up_to_limit_then_blocks() -> None:
    limiter = InMemoryRateLimiter(limit_per_minute=3)
    for _ in range(3):
        limiter.check("user-a")
    with pytest.raises(RateLimitError):
        limiter.check("user-a")


def test_limit_is_tracked_per_key() -> None:
    limiter = InMemoryRateLimiter(limit_per_minute=1)
    limiter.check("user-a")
    limiter.check("user-b")  # independent bucket, still allowed
    with pytest.raises(RateLimitError):
        limiter.check("user-a")


def test_reset_clears_all_state() -> None:
    limiter = InMemoryRateLimiter(limit_per_minute=1)
    limiter.check("user-a")
    limiter.reset()
    limiter.check("user-a")  # allowed again after reset


def test_non_positive_limit_disables_limiting() -> None:
    limiter = InMemoryRateLimiter(limit_per_minute=0)
    for _ in range(100):
        limiter.check("user-a")


def test_default_limit_comes_from_settings() -> None:
    limiter = InMemoryRateLimiter()
    # The default quota is positive in the shipped configuration.
    assert limiter._limit >= 1
