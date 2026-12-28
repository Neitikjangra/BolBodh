"""Tests for LLM output validation.

The validator must not rewrite answers; it only reports whether the four
mandatory sections are present, measures the Hinglish ratio, checks protected
technical terms and enforces length bounds.
"""

from __future__ import annotations

from ai.output_validator import parse_sections, validate_answer

GOOD_ANSWER = (
    "### Simple Hinglish Explanation\n"
    "Overfitting tab hota hai jab model training data ko ratta maar leta hai, "
    "matlab wo noise bhi yaad kar leta hai. Aise model naye data par kharab "
    "perform karta hai, isliye sirf training accuracy dekhna kaafi nahi hai.\n\n"
    "### One Practical Example\n"
    "Socho tum 10 practice sawaal ke exact answers yaad kar liye, aur exam mein "
    "thode alag sawaal aa gaye toh tum phass jaoge. Model ke saath bhi aisa hota "
    "hai jab wo generalise nahi karta.\n\n"
    "### One Common Mistake\n"
    "Bahut students sirf training accuracy dekh kar sochte hain ki model perfect "
    "hai, lekin asli picture validation accuracy se pata chalti hai.\n\n"
    "### One Practice Question\n"
    "Agar training accuracy 99 percent hai aur validation accuracy 60 percent, "
    "toh tum kya conclude karoge? Apne shabdon mein likho.\n"
)


def test_well_formed_answer_is_valid() -> None:
    result = validate_answer(GOOD_ANSWER)
    assert result.format_ok is True
    assert result.missing_sections == []
    assert set(result.sections) == {
        "explanation",
        "example",
        "common_mistake",
        "practice_question",
    }
    assert result.length_ok is True
    assert result.is_valid is True


def test_parse_sections_returns_canonical_keys() -> None:
    sections = parse_sections(GOOD_ANSWER)
    assert sections["explanation"].startswith("Overfitting")
    assert "conclude" in sections["practice_question"]


def test_missing_sections_are_reported() -> None:
    partial = "### Simple Hinglish Explanation\nSirf explanation diya gaya hai yahan."
    result = validate_answer(partial)
    assert result.format_ok is False
    assert "example" in result.missing_sections
    assert "common_mistake" in result.missing_sections
    assert "practice_question" in result.missing_sections


def test_short_answer_is_flagged_but_keeps_format() -> None:
    # Single-character bodies keep the total under the 120-char minimum while
    # still giving every section non-empty content so the format stays valid.
    short = (
        "### Simple Hinglish Explanation\nx\n"
        "### One Practical Example\nx\n"
        "### One Common Mistake\nx\n"
        "### One Practice Question\nx"
    )
    result = validate_answer(short)
    assert result.format_ok is True
    assert result.length_ok is False
    assert result.is_valid is False


def test_protected_terms_are_detected() -> None:
    answer = GOOD_ANSWER + "\nOverfitting aur Learning Rate terms English mein rakho."
    result = validate_answer(answer)
    found = {term.lower() for term in result.protected_terms_found}
    assert "overfitting" in found
    assert "learning rate" in found


def test_expected_terms_generate_warnings() -> None:
    result = validate_answer(
        GOOD_ANSWER,
        expected_terms=["Overfitting", "Nonexistent Technical Term"],
    )
    assert any("Nonexistent Technical Term" in warning for warning in result.warnings)


def test_english_dominant_answer_is_warned() -> None:
    result = validate_answer("### Simple Hinglish Explanation\nThis is plain English only.")
    assert any("English" in warning for warning in result.warnings)


def test_empty_answer_has_all_sections_missing() -> None:
    result = validate_answer("")
    assert result.format_ok is False
    assert len(result.missing_sections) == 4
