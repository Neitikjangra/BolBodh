"""Shared FastAPI dependencies: identity + rate limiting."""

from __future__ import annotations

import uuid

from fastapi import Header

from backend.core.exceptions import ValidationError
from backend.core.rate_limit import rate_limiter
from backend.core.security import normalise_user_id


def get_current_user_id(
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
) -> uuid.UUID:
    """Resolve the calling user's id from the ``X-User-Id`` header.

    The MVP is anonymous: the frontend generates a UUID per browser session.
    A missing header provisions a fresh id. The resolved id is used both for
    data isolation and rate limiting.
    """
    raw = normalise_user_id(x_user_id)
    try:
        return uuid.UUID(raw)
    except ValueError as exc:  # pragma: no cover - guarded by normalise_user_id
        raise ValidationError("Invalid user id.") from exc


def enforce_rate_limit(
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
) -> None:
    """Apply the per-user rate limit. Raises ``RateLimitError`` when exceeded."""
    key = x_user_id or "anonymous"
    rate_limiter.check(key)
