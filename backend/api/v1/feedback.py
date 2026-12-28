"""Feedback endpoint."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.api.deps import get_current_user_id
from backend.database.session import get_db
from backend.schemas.feedback import FeedbackRequest, FeedbackResponse
from backend.services.feedback_service import submit_feedback

router = APIRouter(tags=["feedback"])


@router.post("/feedback", response_model=FeedbackResponse)
def feedback(
    request: FeedbackRequest,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> FeedbackResponse:
    """Submit or update feedback for an answer (one row per message)."""
    return submit_feedback(db, request, user_id)
