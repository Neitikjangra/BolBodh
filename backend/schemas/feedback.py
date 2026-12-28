"""Pydantic schemas for feedback."""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class FeedbackRequest(BaseModel):
    """Feedback submitted for an assistant answer."""

    message_id: UUID
    rating: int = Field(default=0, ge=-1, le=1, description="-1, 0 or 1.")
    feedback_type: Optional[str] = Field(
        default=None,
        description="'thumbs_up', 'thumbs_down', 'explain_more', 'more_example'.",
    )


class FeedbackResponse(BaseModel):
    """Stored feedback record."""

    id: UUID
    message_id: UUID
    rating: int
    feedback_type: Optional[str]
    created_at: datetime
    updated: bool = False
