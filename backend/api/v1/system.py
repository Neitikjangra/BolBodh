"""System endpoints: health, metrics and evaluation summary."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.core.exceptions import DatabaseError
from backend.database.session import check_database, get_db, get_session_factory
from backend.schemas.system import (
    EvaluationSummaryResponse,
    HealthResponse,
    MetricsResponse,
    ServiceStatus,
)
from backend.services.evaluation_service import build_summary
from backend.services.metrics_service import compute_metrics
from ai.model_router import finetuned_available, live_provider_status

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Report backend, database and provider status without exposing secrets."""
    db_status = check_database()
    llm_status = live_provider_status()
    missing = settings.missing_credentials()

    overall = "ok"
    if not db_status.get("connected"):
        overall = "degraded"
    if not llm_status.get("configured"):
        overall = "degraded"

    return HealthResponse(
        status=overall,
        version=settings.app_version,
        environment=settings.environment,
        database=ServiceStatus(
            configured=bool(db_status.get("configured")),
            connected=bool(db_status.get("connected")),
            detail=db_status.get("detail") if settings.debug else None,
        ),
        llm_provider={
            "provider": llm_status.get("provider"),
            "model": llm_status.get("model"),
            "configured": llm_status.get("configured"),
        },
        seed_mode_allowed=settings.allow_seed_mode,
        finetuned_available=finetuned_available(),
        missing_credentials=missing,
        timestamp=datetime.now(timezone.utc),
    )


@router.get("/metrics", response_model=MetricsResponse)
def metrics(db: Session = Depends(get_db)) -> MetricsResponse:
    """Return aggregate usage metrics for the dashboards."""
    return compute_metrics(db)


@router.get("/evaluation/summary", response_model=EvaluationSummaryResponse)
def evaluation_summary() -> EvaluationSummaryResponse:
    """Return the evaluation summary.

    Works even when the database is unavailable by falling back to the latest
    evaluation artefact on disk.
    """
    try:
        session = get_session_factory()()
    except DatabaseError:
        # No database: build the summary from the artefact only.
        return build_summary(None)
    try:
        return build_summary(session)
    except Exception:
        return build_summary(None)
    finally:
        session.close()
