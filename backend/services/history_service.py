"""Conversation history read/delete operations."""

from __future__ import annotations

import uuid
from typing import List

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.core.exceptions import NotFoundError
from backend.models import Conversation, Feedback, Message
from backend.schemas.history import (
    ConversationDetail,
    ConversationSummary,
    DeleteResponse,
    HistoryResponse,
    MessageOut,
)


def list_conversations(db: Session, user_id: uuid.UUID, limit: int = 50) -> HistoryResponse:
    """Return the user's conversations, most recently updated first."""
    count_rows = (
        db.execute(
            select(
                Conversation,
                func.count(Message.id).label("message_count"),
            )
            .outerjoin(Message, Message.conversation_id == Conversation.id)
            .where(Conversation.user_id == user_id)
            .group_by(Conversation.id)
            .order_by(Conversation.updated_at.desc())
            .limit(limit)
        )
        .all()
    )

    total = (
        db.execute(
            select(func.count(Conversation.id)).where(Conversation.user_id == user_id)
        ).scalar_one()
    )

    summaries: List[ConversationSummary] = []
    for conversation, message_count in count_rows:
        summaries.append(
            ConversationSummary(
                id=conversation.id,
                title=conversation.title,
                subject=conversation.subject,
                student_level=conversation.student_level,
                message_count=int(message_count or 0),
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
            )
        )
    return HistoryResponse(total=int(total or 0), conversations=summaries)


def get_conversation(db: Session, conversation_id: uuid.UUID, user_id: uuid.UUID) -> ConversationDetail:
    """Return a single conversation with all its messages."""
    conversation = db.get(Conversation, conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise NotFoundError("Conversation not found.")

    rows = (
        db.execute(
            select(Message, Feedback.rating)
            .outerjoin(Feedback, Feedback.message_id == Message.id)
            .where(Message.conversation_id == conversation_id)
            .order_by(Message.created_at)
        )
        .all()
    )

    messages = [
        MessageOut(
            id=message.id,
            role=message.role,
            content=message.content,
            model_mode=message.model_mode,
            created_at=message.created_at,
            feedback_rating=rating,
        )
        for message, rating in rows
    ]

    return ConversationDetail(
        id=conversation.id,
        title=conversation.title,
        subject=conversation.subject,
        student_level=conversation.student_level,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        messages=messages,
    )


def delete_conversation(
    db: Session, conversation_id: uuid.UUID, user_id: uuid.UUID
) -> DeleteResponse:
    """Delete a conversation (and cascade its messages) if owned by the user."""
    conversation = db.get(Conversation, conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise NotFoundError("Conversation not found.")
    db.delete(conversation)
    db.flush()
    return DeleteResponse(deleted=True, conversation_id=conversation_id)
