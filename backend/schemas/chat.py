"""Pydantic schemas for chat requests and responses."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from backend.core.constants import STUDENT_LEVELS, SUBJECTS


class ChatRequest(BaseModel):
    """Incoming chat request from the frontend."""

    message: str = Field(..., min_length=1, description="The student's question.")
    subject: str = Field(default="Other", description="Selected subject.")
    level: str = Field(default="Beginner", description="Student level.")
    conversation_id: Optional[UUID] = Field(
        default=None, description="Continue an existing conversation."
    )
    mode: str = Field(
        default="auto",
        description="Answer mode: 'auto', 'live' or 'seed'.",
    )

    @field_validator("subject")
    @classmethod
    def _validate_subject(cls, value: str) -> str:
        if value not in SUBJECTS:
            # Unknown subjects are tolerated as free text under 'Other'.
            return "Other"
        return value

    @field_validator("level")
    @classmethod
    def _validate_level(cls, value: str) -> str:
        if value not in STUDENT_LEVELS:
            return "Beginner"
        return value

    @field_validator("mode")
    @classmethod
    def _validate_mode(cls, value: str) -> str:
        allowed = {"auto", "live", "seed"}
        normalised = (value or "auto").lower()
        return normalised if normalised in allowed else "auto"


class AnswerSections(BaseModel):
    """The four mandatory sections of a learning answer."""

    explanation: str = ""
    example: str = ""
    common_mistake: str = ""
    practice_question: str = ""


class ChatResponse(BaseModel):
    """Response returned by POST /api/v1/chat."""

    conversation_id: UUID
    user_message_id: UUID
    answer_message_id: UUID
    answer_sections: AnswerSections
    answer_text: str
    model_mode: str = Field(..., description="'live', 'finetuned' or 'seed'.")
    model_name: str
    provider: str
    latency_ms: int
    language_detected: str
    subject: str
    level: str
    format_ok: bool
    warnings: List[str] = Field(default_factory=list)
    created_at: datetime


class FollowUpRequest(BaseModel):
    """Request to regenerate an answer with a modifier instruction."""

    message_id: UUID
    action: str = Field(..., description="'explain_more' or 'more_example'.")
    subject: str = "Other"
    level: str = "Beginner"

    @field_validator("action")
    @classmethod
    def _validate_action(cls, value: str) -> str:
        allowed = {"explain_more", "more_example"}
        if value not in allowed:
            raise ValueError(f"action must be one of {sorted(allowed)}")
        return value
