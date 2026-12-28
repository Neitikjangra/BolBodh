"""Pydantic schemas for system endpoints (health, metrics, evaluation)."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel


class ServiceStatus(BaseModel):
    """Status of a single dependency."""

    configured: bool
    connected: Optional[bool] = None
    detail: Optional[str] = None


class HealthResponse(BaseModel):
    """Response for GET /api/v1/health."""

    status: str
    version: str
    environment: str
    database: ServiceStatus
    llm_provider: Dict[str, object]
    seed_mode_allowed: bool
    finetuned_available: bool
    missing_credentials: List[str]
    timestamp: datetime


class LatencyStats(BaseModel):
    """Latency summary in milliseconds."""

    p50: Optional[float] = None
    p95: Optional[float] = None
    average: Optional[float] = None
    samples: int = 0


class MetricsResponse(BaseModel):
    """Response for GET /api/v1/metrics."""

    total_conversations: int
    total_questions: int
    total_answers: int
    feedback_count: int
    thumbs_up: int
    thumbs_down: int
    satisfaction_rate: Optional[float] = None
    latency_ms: LatencyStats
    total_estimated_cost: float
    average_cost_per_answer: Optional[float] = None
    model_mode_counts: Dict[str, int]
    updated_at: datetime


class MetricValue(BaseModel):
    """A single evaluation metric."""

    name: str
    value: Optional[float] = None
    target: Optional[str] = None
    n: Optional[int] = None
    status: str = "reported"


class SubjectPerformance(BaseModel):
    """Evaluation performance breakdown by subject or level."""

    label: str
    correctness: Optional[float] = None
    naturalness: Optional[float] = None
    n: int = 0


class AblationRow(BaseModel):
    """One configuration row of the ablation study."""

    configuration: str
    correctness: Optional[float] = None
    naturalness: Optional[float] = None
    format_adherence: Optional[float] = None
    latency_ms: Optional[float] = None
    cost: Optional[float] = None
    status: str = "pending"


class EvaluationSummaryResponse(BaseModel):
    """Response for GET /api/v1/evaluation/summary."""

    dataset_version: Optional[str] = None
    evaluated_answers: int = 0
    metrics: List[MetricValue]
    by_subject: List[SubjectPerformance]
    by_level: List[SubjectPerformance]
    ablation: List[AblationRow]
    last_evaluation_date: Optional[datetime] = None
    notes: List[str] = []
