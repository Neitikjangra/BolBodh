"""Tests for the deterministic, offline AI helper modules.

Covers language detection, keyword-based subject detection and the offline
seed-answer generator. None of these touch the network or the database.
"""

from __future__ import annotations

import pytest

from ai.language_detector import detect_language, hinglish_ratio
from ai.output_validator import parse_sections
from ai.seed_answers import generate_seed_answer
from ai.subject_detector import detect_subject, resolve_subject
from backend.core.constants import SECTION_HEADINGS, Language, Subject


class TestLanguageDetection:
    def test_english_question_is_english(self) -> None:
        assert detect_language("What is overfitting in machine learning?") == Language.ENGLISH

    def test_hinglish_question_is_hinglish(self) -> None:
        assert detect_language("Overfitting kya hota hai bhai?") == Language.HINGLISH

    def test_devanagari_alone_is_hindi(self) -> None:
        # Pure Devanagari with no latin letters must be detected as Hindi.
        assert detect_language("यह कैसे काम करता है") == Language.HINDI

    def test_devanagari_with_latin_is_mixed(self) -> None:
        assert detect_language("यह overfitting क्या है") == Language.MIXED

    def test_blank_text_defaults_to_english(self) -> None:
        assert detect_language("   ") == Language.ENGLISH
        assert detect_language("") == Language.ENGLISH

    def test_hinglish_ratio_is_bounded(self) -> None:
        assert hinglish_ratio("") == 0.0
        assert hinglish_ratio("kya hai bhai") == 1.0
        assert 0.0 <= hinglish_ratio("the model is overfitting here") <= 1.0


class TestSubjectDetection:
    def test_detects_machine_learning(self) -> None:
        subject, confidence = detect_subject("Explain gradient descent and learning rate")
        assert subject == Subject.MACHINE_LEARNING.value
        assert confidence > 0.0

    def test_detects_sql(self) -> None:
        subject, _ = detect_subject("How does an inner join work with group by?")
        assert subject == Subject.SQL.value

    def test_unknown_text_falls_back_to_other(self) -> None:
        subject, confidence = detect_subject("hello there friend")
        assert subject == Subject.OTHER.value
        assert confidence == 0.0

    def test_blank_text_falls_back_to_other(self) -> None:
        subject, confidence = detect_subject("   ")
        assert subject == Subject.OTHER.value
        assert confidence == 0.0

    def test_resolve_subject_honours_explicit_choice(self) -> None:
        assert resolve_subject("SQL", "gradient descent and learning rate") == "SQL"

    def test_resolve_subject_detects_when_other_selected(self) -> None:
        subject = resolve_subject("Other", "pandas dataframe groupby and numpy")
        assert subject == Subject.PYTHON_FOR_DS.value


class TestSeedAnswers:
    def test_seed_answer_is_labelled_seed(self) -> None:
        response = generate_seed_answer(
            "Overfitting kya hai?", "Machine Learning", "Beginner", Language.HINGLISH
        )
        assert response.provider == "seed"
        assert response.model_name == "seed-demo"
        assert response.finish_reason == "seed"
        assert "SEED DEMO MODE" in response.text
        assert "offline fallback" in response.text

    def test_seed_answer_has_all_four_sections(self) -> None:
        response = generate_seed_answer("JOIN kya hai?", "SQL", "Beginner", Language.HINGLISH)
        for heading in SECTION_HEADINGS.values():
            assert heading in response.text

    @pytest.mark.xfail(
        reason=(
            "KNOWN BUG in ai/output_validator.parse_sections: the seed answer's "
            "single-line section bodies each contain their own section keyword "
            "(e.g. the word 'example' inside the example body), so the permissive "
            "heading regex re-classifies those body lines as headings and the "
            "parser returns no sections. The app's own seed output is therefore "
            "reported as format-invalid by validate_answer."
        ),
        strict=False,
    )
    def test_seed_answer_sections_are_parseable(self) -> None:
        response = generate_seed_answer("JOIN kya hai?", "SQL", "Beginner", Language.HINGLISH)
        assert set(parse_sections(response.text)) == {
            "explanation",
            "example",
            "common_mistake",
            "practice_question",
        }

    def test_seed_answer_is_deterministic(self) -> None:
        first = generate_seed_answer("q", "SQL", "Beginner", Language.ENGLISH)
        second = generate_seed_answer("q", "SQL", "Beginner", Language.ENGLISH)
        assert first.text == second.text
