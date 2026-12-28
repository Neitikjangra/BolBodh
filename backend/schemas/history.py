"""Pydantic schemas for conversation history."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel


class MessageOut(BaseModel):
    """A single message in a conversation."""

    id: UUID
    role: str
    content: str
    model_mode: str
    created_at: datetime
    feedback_rating: Optional[int] = None


class ConversationSummary(BaseModel):
    """A conversation as shown in the history list."""

    id: UUID
    title: str
    subject: str
    student_level: str
    message_count: int
    created_at: datetime
    updated_at: datetime


class ConversationDetail(BaseModel):
    """A conversation with all its messages."""

    id: UUID
    title: str
    subject: str
    student_level: str
    created_at: datetime
    updated_at: datetime
    messages: List[MessageOut]


class HistoryResponse(BaseModel):
    """Paginated history listing."""

    total: int
    conversations: List[ConversationSummary]


class DeleteResponse(BaseModel):
    """Confirmation of a delete operation."""

    deleted: bool
    conversation_id: UUID
