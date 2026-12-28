"""Pydantic schemas for the saved-doubts revision list."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class SavedDoubtCreate(BaseModel):
    """Request to bookmark an answer."""

    message_id: UUID
    note: Optional[str] = Field(default=None, max_length=1000)


class SavedDoubtOut(BaseModel):
    """A bookmarked answer."""

    id: UUID
    message_id: UUID
    note: Optional[str] = None
    subject: Optional[str] = None
    student_level: Optional[str] = None
    question: Optional[str] = None
    answer_excerpt: Optional[str] = None
    model_mode: Optional[str] = None
    created_at: datetime


class SavedDoubtList(BaseModel):
    """Listing of bookmarked answers."""

    total: int
    items: List[SavedDoubtOut]


class SavedDoubtDelete(BaseModel):
    """Confirmation of a saved-doubt removal."""

    deleted: bool
    saved_doubt_id: UUID
