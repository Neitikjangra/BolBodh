"""Tests for the system endpoints that must work without a database.

``/health``, ``/`` and ``/api/v1/evaluation/summary`` are deliberately
database-optional: the health probe reports a degraded (not failing) status and
the evaluation summary falls back to on-disk artefacts / ``pending`` metrics.
"""

from __future__ import annotations

from backend.core.config import settings


def test_root_banner(client) -> None:
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == settings.app_name
    assert body["docs"] == "/docs"
    assert body["health"] == "/api/v1/health"


def test_health_endpoint_shape(client) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()

    assert body["version"] == settings.app_version
    assert body["environment"] == settings.environment
    assert body["status"] in {"ok", "degraded"}

    assert isinstance(body["database"]["configured"], bool)
    assert isinstance(body["llm_provider"], dict)
    assert body["seed_mode_allowed"] == settings.allow_seed_mode
    assert body["finetuned_available"] is False
    assert isinstance(body["missing_credentials"], list)
    assert "timestamp" in body


def test_health_reports_missing_credentials(client) -> None:
    body = client.get("/api/v1/health").json()
    if not settings.database_configured:
        assert any("SUPABASE_DB_URL" in item for item in body["missing_credentials"])
    if not settings.llm_configured:
        assert any("GEMINI_API_KEY" in item for item in body["missing_credentials"])


def test_evaluation_summary_works_without_database(client) -> None:
    response = client.get("/api/v1/evaluation/summary")
    assert response.status_code == 200
    body = response.json()
    assert "metrics" in body
    assert "ablation" in body
    assert len(body["metrics"]) > 0
    assert all("name" in metric and "status" in metric for metric in body["metrics"])


def test_docs_are_served(client) -> None:
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200
