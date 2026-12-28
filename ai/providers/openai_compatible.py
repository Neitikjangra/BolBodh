"""Generic OpenAI-compatible provider adapter.

Works with any endpoint that implements the ``/chat/completions`` schema:
OpenAI, OpenRouter, Together, Groq, a local vLLM/Ollama server, etc. Only the
base URL, API key and model name are required.
"""

from __future__ import annotations

import time
from typing import Any, Dict

import httpx

from backend.core.config import settings
from backend.core.exceptions import ProviderError, ProviderTimeoutError
from backend.core.logging import get_logger
from ai.providers.base import DEFAULT_PRICING, ProviderResponse
from ai.providers.http_client import get_http_client

logger = get_logger(__name__)


class OpenAICompatibleProvider:
    """Adapter for any OpenAI-compatible chat completions API."""

    name = "openai_compatible"

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        model: str | None = None,
    ) -> None:
        self.api_key = (
            api_key if api_key is not None else settings.openai_compatible_api_key
        ).strip()
        self.base_url = (
            base_url or settings.openai_compatible_base_url
        ).rstrip("/")
        self.model = model or settings.openai_compatible_model

    def is_configured(self) -> bool:
        return bool(self.api_key and self.base_url and self.model)

    def generate(self, system_prompt: str, user_prompt: str) -> ProviderResponse:
        if not self.is_configured():
            raise ProviderError(
                "OpenAI-compatible provider is not configured. Set "
                "OPENAI_COMPATIBLE_API_KEY, OPENAI_COMPATIBLE_BASE_URL and "
                "OPENAI_COMPATIBLE_MODEL."
            )

        url = f"{self.base_url}/chat/completions"
        payload: Dict[str, Any] = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": settings.llm_temperature,
            "max_tokens": settings.llm_max_output_tokens,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        started = time.perf_counter()
        try:
            response = get_http_client(settings.llm_timeout_seconds).post(
                url, json=payload, headers=headers
            )
        except httpx.TimeoutException as exc:
            raise ProviderTimeoutError(
                "The AI provider took too long to respond. Please retry."
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(
                "Could not reach the AI provider. Please retry shortly."
            ) from exc
        latency_ms = int((time.perf_counter() - started) * 1000)

        if response.status_code >= 400:
            raise ProviderError(
                f"The AI provider returned an error (HTTP {response.status_code})."
            )

        try:
            data = response.json()
            text = data["choices"][0]["message"]["content"].strip()
        except (KeyError, IndexError, ValueError) as exc:
            raise ProviderError("The AI provider returned an unexpected response.") from exc

        if not text:
            raise ProviderError("The AI provider returned an empty answer.")

        usage = data.get("usage", {}) or {}
        input_tokens = usage.get("prompt_tokens")
        output_tokens = usage.get("completion_tokens")

        return ProviderResponse(
            text=text,
            provider=self.name,
            model_name=self.model,
            latency_ms=latency_ms,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=usage.get("total_tokens"),
            estimated_cost=self._estimate_cost(input_tokens, output_tokens),
            finish_reason=data["choices"][0].get("finish_reason"),
            raw={"usage": usage},
        )

    def _estimate_cost(self, input_tokens: int | None, output_tokens: int | None) -> float | None:
        pricing = DEFAULT_PRICING.get(self.model, DEFAULT_PRICING["default"])
        if input_tokens is None and output_tokens is None:
            return None
        cost = (
            (input_tokens or 0) / 1000 * pricing["input"]
            + (output_tokens or 0) / 1000 * pricing["output"]
        )
        return round(cost, 6)
