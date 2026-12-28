"""Tests for model routing.

The router must NEVER silently downgrade a ``live`` request to ``seed``. A
``live`` request without credentials fails loudly with ``ProviderError``; seed
is only ever produced on an explicit ``seed`` request or on ``auto`` with the
seed fallback enabled, and is always labelled ``seed``.

Live-provider calls are exercised by monkeypatching
``ai.model_router.get_live_provider`` so no network access occurs.
"""

from __future__ import annotations

import pytest

import ai.model_router as model_router
from ai.model_router import FinetunedProvider, finetuned_available, route
from backend.core.config import settings
from backend.core.constants import Language, ModelMode
from backend.core.exceptions import ProviderError


def _route(*, requested_mode: str):
    """Call the router with minimal well-formed arguments."""
    return route(
        system_prompt="system",
        user_prompt="user",
        question="Overfitting kya hai?",
        subject="Machine Learning",
        level="Beginner",
        language=Language.HINGLISH,
        requested_mode=requested_mode,
    )


def test_explicit_seed_mode_returns_seed(monkeypatch) -> None:
    monkeypatch.setattr(settings, "allow_seed_mode", True)
    result = _route(requested_mode="seed")
    assert result.mode is ModelMode.SEED
    assert result.response.provider == "seed"


def test_explicit_seed_mode_blocked_when_disabled(monkeypatch) -> None:
    monkeypatch.setattr(settings, "allow_seed_mode", False)
    with pytest.raises(ProviderError):
        _route(requested_mode="seed")


def test_live_request_without_credentials_raises(monkeypatch) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    with pytest.raises(ProviderError):
        _route(requested_mode="live")


def test_live_request_uses_configured_provider(monkeypatch, fake_provider) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(model_router, "get_live_provider", lambda: fake_provider)
    result = _route(requested_mode="live")
    assert result.mode is ModelMode.LIVE
    assert result.response.provider == "fake-live"


def test_live_request_with_credentials_but_no_provider_raises(monkeypatch) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(model_router, "get_live_provider", lambda: None)
    with pytest.raises(ProviderError):
        _route(requested_mode="live")


def test_auto_falls_back_to_seed_when_no_provider(monkeypatch) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "allow_seed_mode", True)
    monkeypatch.setattr(model_router, "get_live_provider", lambda: None)
    result = _route(requested_mode="auto")
    assert result.mode is ModelMode.SEED
    assert result.response.provider == "seed"


def test_auto_uses_provider_when_available(monkeypatch, fake_provider) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(model_router, "get_live_provider", lambda: fake_provider)
    result = _route(requested_mode="auto")
    assert result.mode is ModelMode.LIVE


def test_auto_without_seed_and_without_provider_raises(monkeypatch) -> None:
    monkeypatch.setattr(settings, "model_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "allow_seed_mode", False)
    monkeypatch.setattr(model_router, "get_live_provider", lambda: None)
    with pytest.raises(ProviderError):
        _route(requested_mode="auto")


def test_finetuned_provider_is_not_available() -> None:
    provider = FinetunedProvider()
    assert provider.is_configured() is False
    assert finetuned_available() is False
    with pytest.raises(ProviderError):
        provider.generate("system", "user")
