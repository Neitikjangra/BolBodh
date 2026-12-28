"""Google Gemini provider adapter (free tier friendly).

Uses the public REST endpoint directly via ``httpx`` so no heavyweight SDK is
required. Only the API key is sensitive; it is never logged.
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


class GeminiProvider:
    """Adapter for ``generativelanguage.googleapis.com``."""

    name = "gemini"

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
        api_base: str | None = None,
    ) -> None:
        self.api_key = (api_key if api_key is not None else settings.gemini_api_key).strip()
        self.model = model or settings.gemini_model
        self.api_base = (api_base or settings.gemini_api_base).rstrip("/")

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def generate(self, system_prompt: str, user_prompt: str) -> ProviderResponse:
        if not self.is_configured():
            raise ProviderError(
                "Gemini provider is not configured. Set GEMINI_API_KEY."
            )

        url = f"{self.api_base}/models/{self.model}:generateContent"
        payload: Dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [
                {"role": "user", "parts": [{"text": user_prompt}]},
            ],
            "generationConfig": {
                "temperature": settings.llm_temperature,
                "maxOutputTokens": settings.llm_max_output_tokens,
            },
        }

        started = time.perf_counter()
        try:
            response = get_http_client(settings.llm_timeout_seconds).post(
                url, params={"key": self.api_key}, json=payload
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

        return self._parse_response(response, latency_ms)

    def _parse_response(
        self, response: httpx.Response, latency_ms: int
    ) -> ProviderResponse:
        if response.status_code == 429:
            raise ProviderError(
                "The AI provider is rate-limited right now. Please retry in a moment."
            )
        if response.status_code >= 400:
            logger.warning(
                "Gemini request failed",
                extra={"extra_fields": {"status": response.status_code}},
            )
            raise ProviderError(
                f"The AI provider returned an error (HTTP {response.status_code})."
            )

        try:
            data = response.json()
            candidate = data["candidates"][0]
            parts = candidate.get("content", {}).get("parts", [])
            text = "".join(part.get("text", "") for part in parts).strip()
        except (KeyError, IndexError, ValueError) as exc:
            raise ProviderError("The AI provider returned an unexpected response.") from exc

        if not text:
            reason = candidate.get("finishReason", "unknown")
            raise ProviderError(
                f"The AI provider returned an empty answer (reason: {reason})."
            )

        usage = data.get("usageMetadata", {}) or {}
        input_tokens = usage.get("promptTokenCount")
        output_tokens = usage.get("candidatesTokenCount")
        total_tokens = usage.get("totalTokenCount")

        return ProviderResponse(
            text=text,
            provider=self.name,
            model_name=self.model,
            latency_ms=latency_ms,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=total_tokens,
            estimated_cost=self._estimate_cost(input_tokens, output_tokens),
            finish_reason=candidate.get("finishReason"),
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
