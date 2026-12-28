"""Typed HTTP client for the Hinglish AI backend.

All network access from the Streamlit UI goes through this single client so
error handling and the ``X-User-Id`` header are handled in one place.
"""

from __future__ import annotations

import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests


class ApiError(Exception):
    """Raised when the backend returns an error or is unreachable."""

    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _resolve_base_url() -> str:
    """Resolve the backend base URL from env, then Streamlit secrets."""
    env_url = os.environ.get("BACKEND_BASE_URL")
    if env_url:
        return env_url.rstrip("/")
    import streamlit as st

    secret_files = st.config.get_option("secrets.files") or []
    if any(Path(path).is_file() for path in secret_files):
        secret_url = st.secrets.get("BACKEND_BASE_URL")
        if secret_url:
            return str(secret_url).rstrip("/")
    return "http://localhost:8000"


class ApiClient:
    """Thin wrapper around the REST API."""

    def __init__(self, base_url: Optional[str] = None, user_id: Optional[str] = None) -> None:
        self.base_url = (base_url or _resolve_base_url()).rstrip("/")
        self.user_id = user_id
        self._session = requests.Session()

    # -- internals ------------------------------------------------------
    @property
    def _headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.user_id:
            headers["X-User-Id"] = self.user_id
        return headers

    def _request(self, method: str, path: str, **kwargs: Any) -> Any:
        url = f"{self.base_url}{path}"
        try:
            response = self._session.request(
                method, url, headers=self._headers, timeout=95, **kwargs
            )
        except requests.exceptions.Timeout as exc:
            raise ApiError("The server took too long to respond. Please retry.") from exc
        except requests.exceptions.ConnectionError as exc:
            raise ApiError(
                f"Could not reach the backend at {self.base_url}. "
                "Is the API running?"
            ) from exc

        if response.status_code >= 400:
            message = f"Request failed (HTTP {response.status_code})."
            try:
                payload = response.json()
                if isinstance(payload, dict) and "error" in payload:
                    message = payload["error"].get("message", message)
                elif isinstance(payload, dict) and "detail" in payload:
                    message = _stringify_detail(payload["detail"])
            except ValueError:
                pass
            raise ApiError(message, status_code=response.status_code)

        if not response.content:
            return {}
        return response.json()

    # -- endpoints ------------------------------------------------------
    def health(self) -> Dict[str, Any]:
        return self._request("GET", "/api/v1/health")

    def chat(
        self,
        message: str,
        subject: str,
        level: str,
        conversation_id: Optional[str] = None,
        mode: str = "auto",
    ) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            "message": message,
            "subject": subject,
            "level": level,
            "mode": mode,
        }
        if conversation_id:
            payload["conversation_id"] = conversation_id
        return self._request("POST", "/api/v1/chat", json=payload)

    def followup(
        self, message_id: str, action: str, subject: str, level: str
    ) -> Dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/chat/followup",
            json={
                "message_id": message_id,
                "action": action,
                "subject": subject,
                "level": level,
            },
        )

    def feedback(
        self, message_id: str, rating: int = 0, feedback_type: Optional[str] = None
    ) -> Dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/feedback",
            json={
                "message_id": message_id,
                "rating": rating,
                "feedback_type": feedback_type,
            },
        )

    def history(self, limit: int = 50) -> Dict[str, Any]:
        return self._request("GET", "/api/v1/history", params={"limit": limit})

    def conversation(self, conversation_id: str) -> Dict[str, Any]:
        return self._request("GET", f"/api/v1/history/{conversation_id}")

    def delete_conversation(self, conversation_id: str) -> Dict[str, Any]:
        return self._request("DELETE", f"/api/v1/history/{conversation_id}")

    def metrics(self) -> Dict[str, Any]:
        return self._request("GET", "/api/v1/metrics")

    def evaluation_summary(self) -> Dict[str, Any]:
        return self._request("GET", "/api/v1/evaluation/summary")

    def save_doubt(self, message_id: str, note: Optional[str] = None) -> Dict[str, Any]:
        payload: Dict[str, Any] = {"message_id": message_id}
        if note is not None:
            payload["note"] = note
        return self._request("POST", "/api/v1/saved", json=payload)

    def saved(self, limit: int = 100) -> Dict[str, Any]:
        return self._request("GET", "/api/v1/saved", params={"limit": limit})

    def delete_saved(self, saved_id: str) -> Dict[str, Any]:
        return self._request("DELETE", f"/api/v1/saved/{saved_id}")


def _stringify_detail(detail: Any) -> str:
    """Turn FastAPI validation `detail` structures into a readable string."""
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list):
        parts: List[str] = []
        for item in detail:
            if isinstance(item, dict):
                loc = ".".join(str(p) for p in item.get("loc", []))
                parts.append(f"{loc}: {item.get('msg', 'invalid')}")
            else:
                parts.append(str(item))
        return "; ".join(parts)
    return str(detail)


def new_user_id() -> str:
    """Generate a fresh anonymous user id."""
    return str(uuid.uuid4())
