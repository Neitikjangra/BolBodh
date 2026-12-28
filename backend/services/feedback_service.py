"""Feedback persistence with upsert semantics."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.core.exceptions import NotFoundError, ValidationError
from backend.models import Conversation, Feedback, Message
from backend.schemas.feedback import FeedbackRequest, FeedbackResponse
from backend.core.constants import FeedbackType

_TYPE_TO_RATING = {
    FeedbackType.THUMBS_UP.value: 1,
    FeedbackType.THUMBS_DOWN.value: -1,
    FeedbackType.EXPLAIN_MORE.value: 0,
    FeedbackType.MORE_EXAMPLE.value: 0,
}


def _owned_message(db: Session, message_id: uuid.UUID, user_id: uuid.UUID) -> Message:
    message = db.get(Message, message_id)
    if message is None:
        raise NotFoundError("Message not found.")
    conversation = db.get(Conversation, message.conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise NotFoundError("Message not found.")
    return message


def submit_feedback(
    db: Session, request: FeedbackRequest, user_id: uuid.UUID
) -> FeedbackResponse:
    """Create or update the single feedback row for a message."""
    _owned_message(db, request.message_id, user_id)

    rating = request.rating
    feedback_type = request.feedback_type
    if feedback_type is not None:
        if feedback_type not in _TYPE_TO_RATING:
            raise ValidationError(
                "feedback_type must be one of "
                "'thumbs_up', 'thumbs_down', 'explain_more', 'more_example'."
            )
        # Derive the rating from the feedback type when it is a thumbs action.
        derived = _TYPE_TO_RATING[feedback_type]
        if derived != 0:
            rating = derived

    existing = (
        db.execute(
            select(Feedback).where(Feedback.message_id == request.message_id)
        )
        .scalars()
        .first()
    )
    updated = existing is not None
    if existing is None:
        existing = Feedback(
            message_id=request.message_id,
            rating=rating,
            feedback_type=feedback_type,
        )
        db.add(existing)
    else:
        existing.rating = rating
        existing.feedback_type = feedback_type
    db.flush()

    return FeedbackResponse(
        id=existing.id,
        message_id=existing.message_id,
        rating=existing.rating,
        feedback_type=existing.feedback_type,
        created_at=existing.created_at,
        updated=updated,
    )
