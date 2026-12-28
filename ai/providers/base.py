"""Provider abstraction shared by all LLM adapters."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, Optional, Protocol


@dataclass
class ProviderResponse:
    """Normalised response returned by every provider adapter."""

    text: str
    provider: str
    model_name: str
    latency_ms: int
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    total_tokens: Optional[int] = None
    estimated_cost: Optional[float] = None
    finish_reason: Optional[str] = None
    raw: Dict[str, Any] = field(default_factory=dict)


class BaseProvider(Protocol):
    """Interface every LLM provider adapter implements."""

    name: str

    def is_configured(self) -> bool:
        """Return True when the adapter has the credentials it needs."""

    def generate(self, system_prompt: str, user_prompt: str) -> ProviderResponse:
        """Generate a completion for the given prompts.

        Raises:
            ProviderError: on any provider-side failure.
            ProviderTimeoutError: when the provider exceeds the timeout.
        """


# Approximate USD per 1K tokens, used only for cost *estimates* in logs.
# Values are conservative defaults and clearly labelled as estimates.
DEFAULT_PRICING: Dict[str, Dict[str, float]] = {
    "gemini-2.0-flash": {"input": 0.0001, "output": 0.0004},
    "gemini-1.5-flash": {"input": 0.000075, "output": 0.0003},
    "default": {"input": 0.0, "output": 0.0},
}
