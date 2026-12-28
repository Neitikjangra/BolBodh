"""Chat endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.api.deps import enforce_rate_limit, get_current_user_id
from backend.database.session import get_db
from backend.schemas.chat import ChatRequest, ChatResponse, FollowUpRequest
from backend.services.chat_service import handle_chat, handle_followup

router = APIRouter(tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
def chat(
    request: ChatRequest,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
    _: None = Depends(enforce_rate_limit),
) -> ChatResponse:
    """Ask a study doubt and receive a four-section Hinglish answer."""
    return handle_chat(db, request, user_id)


@router.post("/chat/followup", response_model=ChatResponse)
def followup(
    request: FollowUpRequest,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
    _: None = Depends(enforce_rate_limit),
) -> ChatResponse:
    """Regenerate an answer with 'explain more simply' or 'one more example'."""
    return handle_followup(db, request, user_id)
