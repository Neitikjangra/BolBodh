"""Validation of LLM output before it is shown to a student.

Checks that every answer contains the four mandated sections, measures the
Hinglish ratio, verifies protected technical terms are not mistranslated, and
enforces length bounds. The validator never rewrites the answer; it only
reports issues so the API and evaluation layer can act on them.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, List

from backend.core.constants import ANSWER_SECTIONS, PROTECTED_TERMS
from ai.language_detector import hinglish_ratio

# Canonical section headings, matched after markdown/list punctuation is
# stripped. Matching is intentionally *strict* (near-exact, short lines only) so
# that body sentences which merely mention a word like "example" are never
# mistaken for headings.
_CANONICAL_HEADINGS: Dict[str, str] = {
    "simple hinglish explanation": "explanation",
    "hinglish explanation": "explanation",
    "explanation": "explanation",
    "one practical example": "example",
    "practical example": "example",
    "example": "example",
    "one common mistake": "common_mistake",
    "common mistake": "common_mistake",
    "mistake": "common_mistake",
    "one practice question": "practice_question",
    "practice question": "practice_question",
}

# A heading is a short labelled line, never a full sentence.
_MAX_HEADING_CHARS = 60

_MARKDOWN_HEADING_RE = re.compile(r"^#{1,6}\s*")
_NUMBER_PREFIX_RE = re.compile(r"^\d+[\.\)]\s*")

_MIN_ANSWER_CHARS = 120
_MAX_ANSWER_CHARS = 6000


@dataclass
class ValidationResult:
    """Outcome of validating a single answer."""

    sections: Dict[str, str] = field(default_factory=dict)
    missing_sections: List[str] = field(default_factory=list)
    hinglish_ratio: float = 0.0
    protected_terms_found: List[str] = field(default_factory=list)
    length_ok: bool = True
    warnings: List[str] = field(default_factory=list)

    @property
    def format_ok(self) -> bool:
        return not self.missing_sections

    @property
    def is_valid(self) -> bool:
        return self.format_ok and self.length_ok


def _clean_heading(line: str) -> str:
    """Strip markdown/list punctuation from a candidate heading line."""
    text = line.strip()
    text = _MARKDOWN_HEADING_RE.sub("", text)
    text = text.strip("*_` ").strip()
    text = _NUMBER_PREFIX_RE.sub("", text)
    text = text.strip("*_` ").strip()
    text = text.rstrip(":").strip()
    return text


def _match_section(heading: str) -> str | None:
    """Map a raw heading line to a canonical section key, or ``None``.

    Only short, near-exact heading lines are accepted so that body sentences
    containing words like "example" are not misdetected as headings.
    """
    cleaned = _clean_heading(heading)
    if not cleaned or len(cleaned) > _MAX_HEADING_CHARS:
        return None
    return _CANONICAL_HEADINGS.get(cleaned.lower())


def parse_sections(text: str) -> Dict[str, str]:
    """Split a raw answer into canonical sections using heading detection."""
    sections: Dict[str, str] = {}
    current: str | None = None
    buffer: List[str] = []

    def flush() -> None:
        if current and buffer:
            content = "\n".join(buffer).strip()
            if content:
                # Keep the first occurrence of a heading.
                sections.setdefault(current, content)

    for line in text.splitlines():
        section_key = _match_section(line)
        if section_key:
            flush()
            current = section_key
            buffer = []
        else:
            buffer.append(line)
    flush()
    return sections


def validate_answer(raw_text: str, expected_terms: List[str] | None = None) -> ValidationResult:
    """Validate a raw model answer and return a :class:`ValidationResult`."""
    result = ValidationResult()
    text = (raw_text or "").strip()

    result.sections = parse_sections(text)
    result.missing_sections = [s for s in ANSWER_SECTIONS if s not in result.sections]

    result.hinglish_ratio = round(hinglish_ratio(text), 3)
    if result.hinglish_ratio < 0.04:
        result.warnings.append(
            "Answer may be too English-dominant to feel like natural Hinglish."
        )

    lowered = text.lower()
    result.protected_terms_found = [t for t in PROTECTED_TERMS if t.lower() in lowered]

    if expected_terms:
        missing_terms = [t for t in expected_terms if t.lower() not in lowered]
        if missing_terms:
            result.warnings.append(
                "Expected technical terms not present: " + ", ".join(missing_terms)
            )

    if len(text) < _MIN_ANSWER_CHARS:
        result.length_ok = False
        result.warnings.append("Answer is unusually short.")
    elif len(text) > _MAX_ANSWER_CHARS:
        result.length_ok = False
        result.warnings.append("Answer is unusually long.")

    if result.missing_sections:
        result.warnings.append(
            "Missing sections: " + ", ".join(result.missing_sections)
        )

    return result
