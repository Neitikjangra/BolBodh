"""Shared pytest fixtures for the Hinglish AI Learning Assistant test suite.

The suite is deliberately deterministic and offline:

* no network calls are made and no real credentials are required;
* database-backed tests skip cleanly when ``SUPABASE_DB_URL`` is unset;
* live-LLM tests monkeypatch ``ai.model_router.get_live_provider`` instead of
  calling a real provider.
"""

from __future__ import annotations

import sys
import uuid
from pathlib import Path

import pytest

# Make the repository root importable (``backend``, ``ai``, ...) regardless of
# the directory pytest is invoked from.
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.core.config import settings  # noqa: E402  (import after sys.path tweak)

# A well-formed, naturally-Hinglish, four-section answer reused by several
# fixtures/tests. It is long enough (>120 chars) to satisfy the validator.
VALID_ANSWER_TEXT = (
    "### Simple Hinglish Explanation\n"
    "Overfitting tab hota hai jab model training data ko ratta maar leta hai, "
    "matlab wo noise bhi yaad kar leta hai. Aise model naye data par kharab "
    "perform karta hai, isliye sirf training accuracy dekhna kaafi nahi hai.\n\n"
    "### One Practical Example\n"
    "Socho tum 10 practice sawaal ke exact answers yaad kar liye, aur exam mein "
    "thode alag sawaal aa gaye toh tum phass jaoge. Model ke saath bhi aisa hi "
    "hota hai jab wo generalise nahi karta.\n\n"
    "### One Common Mistake\n"
    "Bahut students sirf training accuracy dekh kar sochte hain ki model perfect "
    "hai, lekin asli picture validation accuracy se pata chalti hai.\n\n"
    "### One Practice Question\n"
    "Agar training accuracy 99 percent hai aur validation accuracy 60 percent, "
    "toh tum kya conclude karoge? Apne shabdon mein likho.\n"
)

# A fixed, valid UUID used as the anonymous ``X-User-Id`` header in tests.
FIXED_USER_ID = "11111111-1111-1111-1111-111111111111"
OTHER_USER_ID = "22222222-2222-2222-2222-222222222222"


@pytest.fixture(scope="session")
def repo_root() -> Path:
    """Absolute path to the repository root."""
    return ROOT


@pytest.fixture()
def user_id() -> str:
    """A stable, valid UUID string for the ``X-User-Id`` header."""
    return FIXED_USER_ID


@pytest.fixture()
def auth_headers(user_id: str) -> dict[str, str]:
    """Request headers carrying a valid anonymous user id."""
    return {"X-User-Id": user_id}


@pytest.fixture()
def other_auth_headers() -> dict[str, str]:
    """Headers for a *different* user (used for ownership tests)."""
    return {"X-User-Id": OTHER_USER_ID}


@pytest.fixture()
def client():
    """A FastAPI ``TestClient`` bound to the real application object.

    The client is used as a context manager so the application's lifespan
    (startup/shutdown) runs. Startup only probes configuration; it never makes
    a network call when credentials are absent.
    """
    from fastapi.testclient import TestClient

    from backend.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def fake_provider():
    """A stub live provider returning a valid four-section Hinglish answer.

    Mirrors the ``BaseProvider`` protocol closely enough for the router: it
    exposes ``is_configured`` and ``generate``.
    """
    from ai.providers.base import ProviderResponse

    class _FakeProvider:
        name = "fake-live"

        def is_configured(self) -> bool:
            return True

        def generate(self, system_prompt: str, user_prompt: str) -> ProviderResponse:
            return ProviderResponse(
                text=VALID_ANSWER_TEXT,
                provider="fake-live",
                model_name="fake-model",
                latency_ms=7,
                input_tokens=11,
                output_tokens=22,
                total_tokens=33,
                estimated_cost=0.0,
                finish_reason="stop",
                raw={"stub": True},
            )

    return _FakeProvider()


@pytest.fixture()
def fake_answer_text() -> str:
    """The exact text returned by :func:`fake_provider`."""
    return VALID_ANSWER_TEXT


@pytest.fixture()
def db_required():
    """Skip a test when no database is configured.

    The project targets Supabase PostgreSQL exclusively (no SQLite fallback),
    so database-backed tests must not run without ``SUPABASE_DB_URL``.
    """
    if not settings.database_configured:
        pytest.skip("Database not configured (SUPABASE_DB_URL is unset).")


@pytest.fixture()
def new_uuid() -> str:
    """A random, valid UUID string (for messages/conversations)."""
    return str(uuid.uuid4())
