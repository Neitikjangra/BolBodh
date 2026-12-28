"""Aggregate metrics used by the metrics + evaluation dashboards."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.models import Conversation, Feedback, Message, ModelLog
from backend.schemas.system import LatencyStats, MetricsResponse


def compute_metrics(db: Session) -> MetricsResponse:
    """Compute dashboard aggregates in SQL without loading telemetry rows."""
    totals = db.execute(
        select(
            select(func.count(Conversation.id)).scalar_subquery(),
            select(func.count(Message.id))
            .where(Message.role == "user")
            .scalar_subquery(),
            select(func.count(Message.id))
            .where(Message.role == "assistant")
            .scalar_subquery(),
            select(func.count(Feedback.id)).scalar_subquery(),
            select(func.count(Feedback.id))
            .where(Feedback.rating == 1)
            .scalar_subquery(),
            select(func.count(Feedback.id))
            .where(Feedback.rating == -1)
            .scalar_subquery(),
            select(func.coalesce(func.sum(ModelLog.estimated_cost), 0)).scalar_subquery(),
        )
    ).one()
    (
        total_conversations,
        total_questions,
        total_answers,
        feedback_count,
        thumbs_up,
        thumbs_down,
        total_cost,
    ) = totals
    total_conversations = int(total_conversations or 0)
    total_questions = int(total_questions or 0)
    total_answers = int(total_answers or 0)
    feedback_count = int(feedback_count or 0)
    thumbs_up = int(thumbs_up or 0)
    thumbs_down = int(thumbs_down or 0)
    rated = thumbs_up + thumbs_down
    satisfaction = round(thumbs_up / rated, 3) if rated else None

    latency_stats = db.execute(
        select(
            func.percentile_cont(0.5).within_group(ModelLog.latency_ms),
            func.percentile_cont(0.95).within_group(ModelLog.latency_ms),
            func.avg(ModelLog.latency_ms),
            func.count(ModelLog.id),
        ).where(ModelLog.status == "success")
    ).one()
    p50, p95, average_latency, latency_samples = latency_stats

    total_cost = float(total_cost or 0)
    avg_cost = round(total_cost / total_answers, 6) if total_answers else None

    mode_rows = db.execute(
        select(Message.model_mode, func.count(Message.id))
        .where(Message.role == "assistant")
        .group_by(Message.model_mode)
    ).all()
    mode_counts = {mode: int(count) for mode, count in mode_rows}

    return MetricsResponse(
        total_conversations=total_conversations,
        total_questions=total_questions,
        total_answers=total_answers,
        feedback_count=feedback_count,
        thumbs_up=thumbs_up,
        thumbs_down=thumbs_down,
        satisfaction_rate=satisfaction,
        latency_ms=LatencyStats(
            p50=round(float(p50), 2) if p50 is not None else None,
            p95=round(float(p95), 2) if p95 is not None else None,
            average=round(float(average_latency), 2)
            if average_latency is not None
            else None,
            samples=int(latency_samples or 0),
        ),
        total_estimated_cost=round(total_cost, 6),
        average_cost_per_answer=avg_cost,
        model_mode_counts=mode_counts,
        updated_at=datetime.now(timezone.utc),
    )
