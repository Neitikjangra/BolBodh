"""Conversation history endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.api.deps import get_current_user_id
from backend.database.session import get_db
from backend.schemas.history import (
    ConversationDetail,
    DeleteResponse,
    HistoryResponse,
)
from backend.services import history_service

router = APIRouter(tags=["history"])


@router.get("/history", response_model=HistoryResponse)
def list_history(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> HistoryResponse:
    """List the current user's conversations."""
    return history_service.list_conversations(db, user_id, limit=limit)


@router.get("/history/{conversation_id}", response_model=ConversationDetail)
def get_history(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> ConversationDetail:
    """Fetch a single conversation with all messages."""
    return history_service.get_conversation(db, conversation_id, user_id)


@router.delete("/history/{conversation_id}", response_model=DeleteResponse)
def delete_history(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> DeleteResponse:
    """Delete a conversation owned by the current user."""
    return history_service.delete_conversation(db, conversation_id, user_id)
