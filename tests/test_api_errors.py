"""Tests for the structured error contract.

Every domain error must surface as ``{"error": {"code", "message"}}`` with the
right HTTP status, and unhandled exceptions must never leak internal details.
"""

from __future__ import annotations

import asyncio
import json

import pytest

from backend.core.config import settings
from backend.core.exceptions import (
    DatabaseError,
    ForbiddenError,
    NotFoundError,
    ProviderError,
    RateLimitError,
    ValidationError,
)
from backend.main import app_error_handler, unhandled_error_handler


@pytest.mark.parametrize(
    ("exc", "expected_status", "expected_code"),
    [
        (ValidationError("bad input"), 422, "validation_error"),
        (NotFoundError("missing"), 404, "not_found"),
        (ForbiddenError("nope"), 403, "forbidden"),
        (ProviderError("provider down"), 503, "provider_error"),
        (DatabaseError("db down"), 503, "database_error"),
        (RateLimitError("slow down"), 429, "rate_limited"),
    ],
)
def test_app_error_handler_shape(exc, expected_status: int, expected_code: str) -> None:
    response = asyncio.run(app_error_handler(None, exc))
    assert response.status_code == expected_status
    payload = json.loads(response.body)
    assert payload["error"]["code"] == expected_code
    assert payload["error"]["message"] == exc.message


def test_unhandled_error_handler_does_not_leak_detail() -> None:
    secret = "internal-secret-detail"
    response = asyncio.run(unhandled_error_handler(None, RuntimeError(secret)))
    assert response.status_code == 500
    payload = json.loads(response.body)
    assert payload["error"]["code"] == "internal_error"
    assert secret not in json.dumps(payload)


def test_unknown_route_returns_404(client) -> None:
    assert client.get("/api/v1/definitely-not-a-route").status_code == 404


def test_chat_without_database_returns_structured_503(client) -> None:
    if settings.database_configured:
        pytest.skip("Database is configured; this test targets the unconfigured path.")

    response = client.post("/api/v1/chat", json={"message": "Overfitting kya hai?"})
    assert response.status_code == 503
    payload = response.json()
    assert payload["error"]["code"] == "database_error"
    assert payload["error"]["message"]
