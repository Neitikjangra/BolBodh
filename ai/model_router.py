"""Model router.

Selects which backend produces an answer:

* ``live``  -> configured hosted provider (Gemini / OpenAI-compatible).
* ``finetuned`` -> a real fine-tuned checkpoint. Disabled until one exists;
  we never claim fine-tuning without a checkpoint.
* ``seed``  -> offline deterministic fallback (never labelled as live).

The router NEVER silently downgrades from live to seed. If live is requested but
unavailable, it raises :class:`ProviderError`. Downgrade to seed only happens
when the caller explicitly requests ``seed`` or ``auto`` mode with seed allowed,
and the resulting answer is always labelled ``seed``.
"""

from __future__ import annotations

from dataclasses import dataclass

from backend.core.config import settings
from backend.core.constants import Language, ModelMode
from backend.core.exceptions import ProviderError
from backend.core.logging import get_logger
from ai.providers.base import ProviderResponse
from ai.providers.gemini import GeminiProvider
from ai.providers.openai_compatible import OpenAICompatibleProvider
from ai.seed_answers import generate_seed_answer

logger = get_logger(__name__)


class FinetunedProvider:
    """Placeholder for a future fine-tuned checkpoint.

    Deliberately reports "not configured" so the router can report that the
    fine-tuned model is pending rather than fabricating a result.
    """

    name = "finetuned"

    def is_configured(self) -> bool:
        return False

    def generate(self, system_prompt: str, user_prompt: str) -> ProviderResponse:
        raise ProviderError(
            "The fine-tuned model is not available yet (no trained checkpoint). "
            "This capability is marked as pending."
        )


@dataclass
class RouterResult:
    """Result of routing a request to a provider."""

    response: ProviderResponse
    mode: ModelMode


def get_live_provider():
    """Return the configured live provider adapter, or ``None``."""
    if settings.model_provider == "gemini":
        provider = GeminiProvider()
    elif settings.model_provider == "openai_compatible":
        provider = OpenAICompatibleProvider()
    else:
        logger.warning(
            "Unknown model provider configured",
            extra={"extra_fields": {"provider": settings.model_provider}},
        )
        return None
    return provider if provider.is_configured() else None


def live_provider_status() -> dict:
    """Return a redacted status dict describing the live provider."""
    configured = get_live_provider() is not None
    model = (
        settings.gemini_model
        if settings.model_provider == "gemini"
        else settings.openai_compatible_model
    )
    return {
        "provider": settings.model_provider,
        "model": model or None,
        "configured": configured,
    }


def route(
    *,
    system_prompt: str,
    user_prompt: str,
    question: str,
    subject: str,
    level: str,
    language: Language,
    requested_mode: str = "auto",
) -> RouterResult:
    """Route a request and return a :class:`RouterResult`.

    Args:
        requested_mode: ``"live"`` | ``"auto"`` | ``"seed"``.
    """
    requested = (requested_mode or "auto").lower()

    if requested == "seed":
        if not settings.allow_seed_mode:
            raise ProviderError("Seed demo mode is disabled.")
        return RouterResult(
            response=generate_seed_answer(question, subject, level, language),
            mode=ModelMode.SEED,
        )

    if requested == "live" and not settings.llm_configured:
        # Explicit live request with no credentials must fail loudly.
        raise ProviderError(
            "Live AI answers are not available: no model provider is configured. "
            "Set GEMINI_API_KEY (or configure the OpenAI-compatible provider)."
        )

    provider = get_live_provider()
    if provider is not None:
        response = provider.generate(system_prompt, user_prompt)
        return RouterResult(response=response, mode=ModelMode.LIVE)

    # No live provider available.
    if requested == "live":
        raise ProviderError(
            "Live AI answers are not available: the configured provider is not set up."
        )

    # requested == auto
    if settings.allow_seed_mode:
        logger.warning("Falling back to SEED mode (explicitly labelled, not live)")
        return RouterResult(
            response=generate_seed_answer(question, subject, level, language),
            mode=ModelMode.SEED,
        )

    raise ProviderError(
        "No model provider is configured and seed mode is disabled."
    )


def finetuned_available() -> bool:
    """Whether a fine-tuned checkpoint is available (always False for now)."""
    return bool(settings.use_finetuned_model and settings.finetuned_model_path)
