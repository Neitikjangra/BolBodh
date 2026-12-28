"""Tests for dynamic prompt construction.

The prompt builder must weave subject, level, language, format and safety
rules into one system prompt plus a user turn, and expose machine-readable
metadata describing what was requested.
"""

from __future__ import annotations

from ai.prompt_builder import build_prompt, build_system_prompt
from backend.core.constants import ANSWER_SECTIONS, SECTION_HEADINGS, Language


def test_system_prompt_mentions_subject_level_and_language() -> None:
    prompt = build_system_prompt("SQL", "Beginner", Language.HINGLISH)
    assert "SUBJECT: SQL" in prompt
    assert "BEGINNER" in prompt
    assert "Hinglish" in prompt
    assert SECTION_HEADINGS["explanation"] in prompt


def test_system_prompt_includes_safety_and_term_rules() -> None:
    prompt = build_system_prompt("Machine Learning", "Intermediate", Language.HINGLISH)
    assert "SAFETY AND ACCURACY RULES" in prompt
    assert "technical terms in english" in prompt.lower()


def test_unknown_subject_and_level_use_safe_defaults() -> None:
    prompt = build_system_prompt("Underwater Basket Weaving", "Unknown", Language.ENGLISH)
    # Falls back to the generic "Other" context block and Intermediate block.
    assert "SUBJECT: Underwater Basket Weaving" in prompt
    assert "INTERMEDIATE" in prompt


def test_build_prompt_embeds_question_and_metadata() -> None:
    built = build_prompt(
        "Overfitting kya hai?",
        "Machine Learning",
        "Intermediate",
        Language.HINGLISH,
    )
    assert built.system
    assert "STUDENT QUESTION" in built.user
    assert "Overfitting kya hai?" in built.user
    assert built.metadata["subject"] == "Machine Learning"
    assert built.metadata["level"] == "Intermediate"
    assert built.metadata["language"] == Language.HINGLISH.value
    assert built.metadata["sections_required"] == ",".join(ANSWER_SECTIONS)
    for heading in SECTION_HEADINGS.values():
        assert heading in built.metadata["headings"]


def test_extra_instruction_is_appended() -> None:
    built = build_prompt(
        "q",
        "SQL",
        "Beginner",
        Language.ENGLISH,
        extra_instruction="PLEASE MAKE IT SIMPLER",
    )
    assert "ADDITIONAL INSTRUCTION" in built.user
    assert "PLEASE MAKE IT SIMPLER" in built.user


def test_conversation_history_is_included() -> None:
    history = [
        {"role": "user", "content": "pehla sawaal"},
        {"role": "assistant", "content": "pehla jawaab"},
    ]
    built = build_prompt(
        "dusra sawaal",
        "SQL",
        "Beginner",
        Language.HINGLISH,
        conversation_history=history,
    )
    assert "Previous conversation for context" in built.user
    assert "Student: pehla sawaal" in built.user
    assert "Tutor: pehla jawaab" in built.user


def test_system_prompt_is_stable_across_language() -> None:
    """Subject/level steering must not depend on the detected language value."""
    english = build_system_prompt("SQL", "Beginner", Language.ENGLISH)
    hinglish = build_system_prompt("SQL", "Beginner", Language.HINGLISH)
    assert english != hinglish  # the language line differs...
    assert "SUBJECT: SQL" in english and "SUBJECT: SQL" in hinglish
