"""Input sanitisation, prompt-injection resistance and identity helpers.

The MVP is anonymous: each browser session is issued a client-side UUID which
is sent as the ``X-User-Id`` header. The backend validates its format and
auto-provisions a ``users`` row on first sight. This gives per-user data
isolation without collecting personal information.
"""

from __future__ import annotations

import re
import uuid

from backend.core.config import settings
from backend.core.exceptions import ForbiddenError, ValidationError
from backend.core.logging import get_logger

logger = get_logger(__name__)

# Patterns that frequently indicate prompt-injection attempts.
_INJECTION_PATTERNS = [
    r"ignore (all )?(previous|prior|above) instructions",
    r"disregard (the )?(system|previous) prompt",
    r"you are now (a|an|in)",
    r"reveal (your )?(system )?(prompt|instructions)",
    r"print (your )?(system )?(prompt|instructions)",
    r"act as .* (assistant|developer|admin)",
    r"jailbreak",
    r"developer mode",
]

_INJECTION_RE = re.compile("|".join(_INJECTION_PATTERNS), re.IGNORECASE)

# Control characters that should never appear in a user question.
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def normalise_user_id(raw: str | None) -> str:
    """Validate a client-supplied user id, or mint a new one."""
    if not raw:
        return str(uuid.uuid4())
    try:
        return str(uuid.UUID(raw))
    except (ValueError, AttributeError, TypeError) as exc:
        raise ValidationError("X-User-Id must be a valid UUID.") from exc


def sanitise_question(text: str) -> str:
    """Clean and length-check a student question.

    The text is not rewritten (we want the student's authentic Hinglish), but
    control characters are stripped and an over-length guard is enforced. The
    question is never executed as instructions; the prompt builder treats it as
    untrusted data, so we only neutralise the most obvious injection markers by
    wrapping, not by editing content the student may legitimately want.
    """
    if text is None or not text.strip():
        raise ValidationError("Question must not be empty.")

    cleaned = _CONTROL_RE.sub("", text).strip()

    if len(cleaned) > settings.max_question_chars:
        raise ValidationError(
            f"Question is too long ({len(cleaned)} characters). "
            f"Maximum is {settings.max_question_chars}."
        )
    return cleaned


def detect_prompt_injection(text: str) -> bool:
    """Return True if the text looks like a prompt-injection attempt."""
    return bool(_INJECTION_RE.search(text))


def assert_safe_question(text: str) -> None:
    """Raise ``ForbiddenError`` when a question looks like an injection attempt.

    The prompt builder also hardens against injection structurally, but we
    refuse the most blatant attempts outright and log them.
    """
    if detect_prompt_injection(text):
        logger.warning("Blocked potential prompt-injection attempt")
        raise ForbiddenError(
            "Your message looks like an attempt to change the assistant's "
            "instructions. Please ask a normal study question."
        )
