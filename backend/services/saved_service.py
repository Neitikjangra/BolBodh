"""Saved-doubts (revision list) persistence."""

from __future__ import annotations

import uuid
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from backend.core.exceptions import NotFoundError
from backend.models import Conversation, Message, SavedDoubt
from backend.schemas.saved import (
    SavedDoubtCreate,
    SavedDoubtDelete,
    SavedDoubtList,
    SavedDoubtOut,
)

_EXCERPT_CHARS = 280


def _owned_message(db: Session, message_id: uuid.UUID, user_id: uuid.UUID) -> Message:
    """Return the message if it belongs to a conversation owned by the user."""
    message = db.get(Message, message_id)
    if message is None:
        raise NotFoundError("Message not found.")
    conversation = db.get(Conversation, message.conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise NotFoundError("Message not found.")
    return message


def _question_for(db: Session, conversation_id: uuid.UUID, answer: Message) -> Optional[str]:
    """Best-effort lookup of the user question that preceded an answer."""
    content = db.execute(
        select(Message.content)
        .where(
            Message.conversation_id == conversation_id,
            Message.role == "user",
            Message.created_at <= answer.created_at,
        )
        .order_by(Message.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    return content


def _to_out(db: Session, saved: SavedDoubt) -> SavedDoubtOut:
    """Build the API representation from an ORM row."""
    message = db.get(Message, saved.message_id)
    conversation = db.get(Conversation, message.conversation_id) if message else None
    question = (
        _question_for(db, conversation.id, message)
        if message and conversation
        else None
    )
    return _build_out(saved, message, conversation, question)


def _build_out(
    saved: SavedDoubt,
    message: Optional[Message],
    conversation: Optional[Conversation],
    question: Optional[str],
) -> SavedDoubtOut:
    """Build the API representation from already-loaded rows."""
    answer_text = message.content if message else None
    excerpt = None
    if answer_text:
        excerpt = answer_text[:_EXCERPT_CHARS] + (
            "…" if len(answer_text) > _EXCERPT_CHARS else ""
        )
    return SavedDoubtOut(
        id=saved.id,
        message_id=saved.message_id,
        note=saved.note,
        subject=conversation.subject if conversation else None,
        student_level=conversation.student_level if conversation else None,
        question=question,
        answer_excerpt=excerpt,
        model_mode=message.model_mode if message else None,
        created_at=saved.created_at,
    )


def save_doubt(db: Session, request: SavedDoubtCreate, user_id: uuid.UUID) -> SavedDoubtOut:
    """Bookmark an answer. Idempotent for a given (user, message) pair."""
    _owned_message(db, request.message_id, user_id)

    existing = (
        db.execute(
            select(SavedDoubt).where(
                SavedDoubt.user_id == user_id,
                SavedDoubt.message_id == request.message_id,
            )
        )
        .scalars()
        .first()
    )
    if existing is None:
        existing = SavedDoubt(
            user_id=user_id,
            message_id=request.message_id,
            note=request.note,
        )
        db.add(existing)
    elif request.note is not None:
        existing.note = request.note
    db.flush()
    return _to_out(db, existing)


def list_saved(db: Session, user_id: uuid.UUID, limit: int = 100) -> SavedDoubtList:
    """Return saved doubts with one joined query, newest first."""
    answer = aliased(Message)
    question = (
        select(Message.content)
        .where(
            Message.conversation_id == answer.conversation_id,
            Message.role == "user",
            Message.created_at <= answer.created_at,
        )
        .order_by(Message.created_at.desc())
        .limit(1)
        .correlate(answer)
        .scalar_subquery()
    )
    rows = db.execute(
        select(SavedDoubt, answer, Conversation, question.label("question"))
        .join(answer, SavedDoubt.message_id == answer.id)
        .join(Conversation, answer.conversation_id == Conversation.id)
        .where(SavedDoubt.user_id == user_id)
        .order_by(SavedDoubt.created_at.desc())
        .limit(limit)
    ).all()
    items = [
        _build_out(saved, message, conversation, prior_question)
        for saved, message, conversation, prior_question in rows
    ]
    return SavedDoubtList(total=len(items), items=items)


def delete_saved(db: Session, saved_id: uuid.UUID, user_id: uuid.UUID) -> SavedDoubtDelete:
    """Remove a bookmark if it belongs to the user."""
    saved = db.get(SavedDoubt, saved_id)
    if saved is None or saved.user_id != user_id:
        raise NotFoundError("Saved doubt not found.")
    db.delete(saved)
    db.flush()
    return SavedDoubtDelete(deleted=True, saved_doubt_id=saved_id)
