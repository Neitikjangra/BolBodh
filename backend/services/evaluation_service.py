"""Evaluation summary assembly.

Reads the latest evaluation artefact (produced by ``evaluation/evaluate.py``)
when present, and merges it with the persisted ``evaluation_results`` table.
When nothing has been evaluated yet, every metric is reported as ``pending``
rather than fabricating numbers.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.core.logging import get_logger
from backend.models import EvaluationResult
from backend.schemas.system import (
    AblationRow,
    EvaluationSummaryResponse,
    MetricValue,
    SubjectPerformance,
)

logger = get_logger(__name__)

# Expected metrics with the targets from the product spec.
_METRIC_TARGETS: List[dict] = [
    {"name": "answer_correctness", "target": ">= 4.0 / 5"},
    {"name": "hinglish_naturalness", "target": ">= 4.0 / 5"},
    {"name": "format_follow_rate", "target": ">= 95%"},
    {"name": "technical_term_accuracy", "target": ">= 90%"},
    {"name": "user_satisfaction", "target": ">= 80%"},
    {"name": "latency_p50_ms", "target": "<= 3000 ms"},
    {"name": "latency_p95_ms", "target": "<= 8000 ms"},
    {"name": "cost_per_answer", "target": "<= 1 INR (report actual)"},
]

_ABLATION_CONFIGS = [
    "A. Base model only",
    "B. Base model + Hinglish prompt",
    "C. Fine-tuned model",
    "D. Fine-tuned model + Hinglish prompt",
]


def _load_artifact() -> Optional[dict]:
    """Load the latest evaluation summary JSON if it exists."""
    path = Path(settings.eval_results_path) / "latest_summary.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        logger.warning(
            "Could not read evaluation artefact",
            extra={"extra_fields": {"error_type": type(exc).__name__}},
        )
        return None


def _db_metrics(db: Optional[Session]) -> dict:
    """Return the newest metric value per metric name from the DB.

    Returns an empty mapping when the database is unavailable or empty.
    """
    if db is None:
        return {}
    try:
        rows = (
            db.execute(
                select(EvaluationResult).order_by(EvaluationResult.evaluation_date.desc())
            )
            .scalars()
            .all()
        )
    except Exception as exc:  # database down / not configured
        logger.warning(
            "Could not read evaluation_results from the database",
            extra={"extra_fields": {"error_type": type(exc).__name__}},
        )
        return {}
    latest: dict = {}
    for row in rows:
        latest.setdefault(row.metric_name, row)
    return latest


def build_summary(db: Optional[Session]) -> EvaluationSummaryResponse:
    """Build the evaluation summary response."""
    artifact = _load_artifact()
    db_metrics = _db_metrics(db)

    notes: List[str] = []
    metrics: List[MetricValue] = []
    evaluated_answers = 0
    dataset_version: Optional[str] = None
    last_date: Optional[datetime] = None

    if artifact:
        dataset_version = artifact.get("dataset_version")
        evaluated_answers = int(artifact.get("evaluated_answers", 0) or 0)
        values = artifact.get("metrics", {})
        for spec in _METRIC_TARGETS:
            raw = values.get(spec["name"])
            metrics.append(
                MetricValue(
                    name=spec["name"],
                    value=raw if isinstance(raw, (int, float)) else None,
                    target=spec["target"],
                    n=artifact.get("n"),
                    status="reported" if isinstance(raw, (int, float)) else "pending",
                )
            )
        last_date = _parse_date(artifact.get("evaluation_date"))
        notes.append(
            "Metrics loaded from evaluation/results/latest_summary.json."
        )
    elif db_metrics:
        for spec in _METRIC_TARGETS:
            row = db_metrics.get(spec["name"])
            metrics.append(
                MetricValue(
                    name=spec["name"],
                    value=float(row.metric_value) if row else None,
                    target=spec["target"],
                    n=None,
                    status="reported" if row else "pending",
                )
            )
            if row and (last_date is None or row.evaluation_date > last_date):
                last_date = row.evaluation_date
            if row and dataset_version is None:
                dataset_version = row.dataset_version
        notes.append("Metrics loaded from the evaluation_results table.")
    else:
        for spec in _METRIC_TARGETS:
            metrics.append(
                MetricValue(name=spec["name"], target=spec["target"], status="pending")
            )
        notes.append(
            "No evaluation has been run yet. All metrics are marked pending. "
            "Run `python -m evaluation.evaluate` to populate results."
        )

    by_subject = _breakdown_from_artifact(artifact, "by_subject")
    by_level = _breakdown_from_artifact(artifact, "by_level")
    ablation = _ablation_from_artifact(artifact)

    return EvaluationSummaryResponse(
        dataset_version=dataset_version,
        evaluated_answers=evaluated_answers,
        metrics=metrics,
        by_subject=by_subject,
        by_level=by_level,
        ablation=ablation,
        last_evaluation_date=last_date,
        notes=notes,
    )


def _parse_date(value) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return datetime.now(timezone.utc)


def _breakdown_from_artifact(artifact: Optional[dict], key: str) -> List[SubjectPerformance]:
    if not artifact:
        return []
    entries = artifact.get(key) or []
    result: List[SubjectPerformance] = []
    for entry in entries:
        result.append(
            SubjectPerformance(
                label=str(entry.get("label", "?")),
                correctness=entry.get("correctness"),
                naturalness=entry.get("naturalness"),
                n=int(entry.get("n", 0) or 0),
            )
        )
    return result


def _ablation_from_artifact(artifact: Optional[dict]) -> List[AblationRow]:
    rows: List[AblationRow] = []
    ablation = (artifact or {}).get("ablation") or {}
    for config in _ABLATION_CONFIGS:
        key = config.split(".")[0]  # "A", "B", "C", "D"
        data = ablation.get(key)
        if not data:
            rows.append(AblationRow(configuration=config, status="pending"))
            continue
        rows.append(
            AblationRow(
                configuration=config,
                correctness=data.get("correctness"),
                naturalness=data.get("naturalness"),
                format_adherence=data.get("format_adherence"),
                latency_ms=data.get("latency_ms"),
                cost=data.get("cost"),
                status=data.get("status", "reported"),
            )
        )
    return rows
