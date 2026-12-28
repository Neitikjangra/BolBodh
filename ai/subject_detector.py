"""Keyword-based subject detection.

Given a student's question, infer the most likely subject. The selected subject
in the UI always takes precedence; detection is used to (a) auto-suggest a
subject on the dashboard and (b) enrich the prompt when the student picks
"Other".
"""

from __future__ import annotations

from typing import List, Tuple

from backend.core.constants import SUBJECT_KEYWORDS, Subject


def detect_subject(text: str) -> Tuple[str, float]:
    """Return ``(subject, confidence)`` for the given text.

    Confidence is a simple score in the range 0.0 - 1.0 based on the share of
    matched keywords for the winning subject. Falls back to "Other".
    """
    if not text or not text.strip():
        return Subject.OTHER.value, 0.0

    lowered = text.lower()
    scores: List[Tuple[str, int]] = []

    for subject, keywords in SUBJECT_KEYWORDS.items():
        score = sum(1 for keyword in keywords if keyword in lowered)
        if score:
            scores.append((subject, score))

    if not scores:
        return Subject.OTHER.value, 0.0

    scores.sort(key=lambda item: item[1], reverse=True)
    best_subject, best_score = scores[0]

    # Confidence: how dominant the best subject is versus total matches.
    total = sum(score for _, score in scores)
    confidence = best_score / total if total else 0.0
    # Scale by number of hits, capped at 1.0 (3+ hits -> full confidence).
    confidence = min(1.0, confidence * min(best_score, 3) / 3 + 0.3 * confidence)
    return best_subject, round(min(1.0, confidence), 2)


def resolve_subject(selected: str | None, question: str) -> str:
    """Resolve the effective subject.

    If the student explicitly chose a subject (other than "Other"), honour it.
    Otherwise fall back to detection.
    """
    if selected and selected != Subject.OTHER.value:
        return selected
    detected, _ = detect_subject(question)
    return detected
