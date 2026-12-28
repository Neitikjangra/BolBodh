"""Chat orchestration: detection -> prompt -> routing -> validation -> persistence."""

from __future__ import annotations

import uuid
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.core.exceptions import NotFoundError
from backend.core.logging import get_logger, log_event
from backend.core.security import assert_safe_question, sanitise_question
from backend.models import Conversation, Message, ModelLog
from backend.schemas.chat import AnswerSections, ChatRequest, ChatResponse, FollowUpRequest
from backend.services.user_service import get_or_create_user
from ai.language_detector import detect_language
from ai.model_router import route
from ai.output_validator import validate_answer
from ai.prompt_builder import build_prompt
from ai.subject_detector import resolve_subject

logger = get_logger(__name__)

_FOLLOWUP_INSTRUCTIONS = {
    "explain_more": (
        "Rewrite your previous answer so it is SIMPLER and easier to "
        "understand, as if explaining to a complete beginner. Keep the four "
        "sections and keep technical terms in English."
    ),
    "more_example": (
        "Keep your previous answer but ADD one more distinct, relatable "
        "practical example. Keep the four sections and keep technical terms "
        "in English."
    ),
}


def _conversation_history(db: Session, conversation_id: uuid.UUID) -> List[dict]:
    rows = (
        db.execute(
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(Message.created_at)
        )
        .scalars()
        .all()
    )
    return [{"role": m.role, "content": m.content} for m in rows]


def _derive_title(question: str) -> str:
    title = question.strip().replace("\n", " ")
    return (title[:77] + "...") if len(title) > 80 else title


def handle_chat(
    db: Session, request: ChatRequest, user_id: uuid.UUID
) -> ChatResponse:
    """Process a chat request end-to-end and persist the result."""
    # 1. Sanitise & safety-check the question.
    question = sanitise_question(request.message)
    assert_safe_question(question)

    # 2. Detect language and resolve subject.
    language = detect_language(question)
    subject = resolve_subject(request.subject, question)

    # 3. Ensure the anonymous user exists.
    get_or_create_user(db, user_id)

    # 4. Load or create the conversation.
    conversation: Optional[Conversation] = None
    if request.conversation_id:
        conversation = db.get(Conversation, request.conversation_id)
        if conversation is None or conversation.user_id != user_id:
            raise NotFoundError("Conversation not found.")
        history = _conversation_history(db, conversation.id)
    else:
        history = []

    if conversation is None:
        conversation = Conversation(
            user_id=user_id,
            title=_derive_title(question),
            subject=subject,
            student_level=request.level,
        )
        db.add(conversation)
        db.flush()

    # 5. Build the prompt.
    prompt = build_prompt(
        question=question,
        subject=subject,
        level=request.level,
        language=language,
        conversation_history=history,
    )

    # 6. Route to a provider.
    result = route(
        system_prompt=prompt.system,
        user_prompt=prompt.user,
        question=question,
        subject=subject,
        level=request.level,
        language=language,
        requested_mode=request.mode,
    )

    # 7. Validate the answer.
    validation = validate_answer(result.response.text)
    sections = AnswerSections(
        explanation=validation.sections.get("explanation", ""),
        example=validation.sections.get("example", ""),
        common_mistake=validation.sections.get("common_mistake", ""),
        practice_question=validation.sections.get("practice_question", ""),
    )

    # 8. Persist messages and telemetry.
    user_message = Message(
        conversation_id=conversation.id,
        role="user",
        content=question,
        model_mode="n/a",
    )
    db.add(user_message)

    answer_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=result.response.text,
        model_mode=result.mode.value,
    )
    db.add(answer_message)
    db.flush()

    db.add(
        ModelLog(
            message_id=answer_message.id,
            provider=result.response.provider,
            model_name=result.response.model_name,
            latency_ms=result.response.latency_ms,
            token_usage={
                "input": result.response.input_tokens,
                "output": result.response.output_tokens,
                "total": result.response.total_tokens,
            },
            estimated_cost=result.response.estimated_cost,
            status="success",
        )
    )
    conversation.subject = subject
    conversation.student_level = request.level
    db.flush()

    log_event(
        logger,
        "chat_handled",
        mode=result.mode.value,
        subject=subject,
        level=request.level,
        latency_ms=result.response.latency_ms,
        format_ok=validation.format_ok,
        question_chars=len(question),
    )

    return ChatResponse(
        conversation_id=conversation.id,
        user_message_id=user_message.id,
        answer_message_id=answer_message.id,
        answer_sections=sections,
        answer_text=result.response.text,
        model_mode=result.mode.value,
        model_name=result.response.model_name,
        provider=result.response.provider,
        latency_ms=result.response.latency_ms,
        language_detected=language.value,
        subject=subject,
        level=request.level,
        format_ok=validation.format_ok,
        warnings=validation.warnings,
        created_at=answer_message.created_at,
    )


def handle_followup(
    db: Session, request: FollowUpRequest, user_id: uuid.UUID
) -> ChatResponse:
    """Regenerate an answer with a modifier instruction ('explain more simply')."""
    previous = db.get(Message, request.message_id)
    if previous is None or previous.role != "assistant":
        raise NotFoundError("Answer message not found.")

    conversation = db.get(Conversation, previous.conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise NotFoundError("Answer message not found.")

    # The original student question is the user message just before this answer.
    question_row = (
        db.execute(
            select(Message)
            .where(
                Message.conversation_id == conversation.id,
                Message.role == "user",
                Message.created_at <= previous.created_at,
            )
            .order_by(Message.created_at.desc())
            .limit(1)
        )
        .scalars()
        .first()
    )
    question = question_row.content if question_row else "the previous question"

    language = detect_language(question)
    history = _conversation_history(db, conversation.id)
    prompt = build_prompt(
        question=question,
        subject=request.subject,
        level=request.level,
        language=language,
        conversation_history=history,
        extra_instruction=_FOLLOWUP_INSTRUCTIONS[request.action],
    )

    result = route(
        system_prompt=prompt.system,
        user_prompt=prompt.user,
        question=question,
        subject=request.subject,
        level=request.level,
        language=language,
        requested_mode="auto",
    )
    validation = validate_answer(result.response.text)

    answer_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=result.response.text,
        model_mode=result.mode.value,
    )
    db.add(answer_message)
    db.flush()

    db.add(
        ModelLog(
            message_id=answer_message.id,
            provider=result.response.provider,
            model_name=result.response.model_name,
            latency_ms=result.response.latency_ms,
            token_usage={
                "input": result.response.input_tokens,
                "output": result.response.output_tokens,
                "total": result.response.total_tokens,
            },
            estimated_cost=result.response.estimated_cost,
            status="success",
        )
    )
    db.flush()

    return ChatResponse(
        conversation_id=conversation.id,
        user_message_id=question_row.id if question_row else answer_message.id,
        answer_message_id=answer_message.id,
        answer_sections=AnswerSections(
            explanation=validation.sections.get("explanation", ""),
            example=validation.sections.get("example", ""),
            common_mistake=validation.sections.get("common_mistake", ""),
            practice_question=validation.sections.get("practice_question", ""),
        ),
        answer_text=result.response.text,
        model_mode=result.mode.value,
        model_name=result.response.model_name,
        provider=result.response.provider,
        latency_ms=result.response.latency_ms,
        language_detected=language.value,
        subject=request.subject,
        level=request.level,
        format_ok=validation.format_ok,
        warnings=validation.warnings,
        created_at=answer_message.created_at,
    )
