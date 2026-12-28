"""Offline seed/demo answers.

Seed mode is a deterministic, dependency-free fallback used only when the live
provider is unavailable AND the caller explicitly opts into demo mode. It is
NEVER presented as a live model answer: the API always labels it ``seed`` and
the content itself states it is offline.

The seed module does not pretend to be a knowledge base. It produces a valid,
correctly structured answer shell that demonstrates format and Hinglish tone so
the UI and pipeline remain usable during provider outages or offline demos.
"""

from __future__ import annotations

import time

from backend.core.constants import Language, StudentLevel
from ai.providers.base import ProviderResponse

_SEED_NOTE = (
    "⚠️ SEED DEMO MODE — ye offline fallback answer hai, kisi live AI model "
    "se generate nahi hua. Live answers ke liye model provider configure karo."
)


def _level_hint(level: str) -> str:
    if level == StudentLevel.BEGINNER.value:
        return "Beginner ke liye hum bilkul basics se shuru karte hain."
    if level == StudentLevel.EXAM_REVISION.value:
        return "Exam Revision ke liye hum definitions aur key points par focus karenge."
    return "Intermediate level ke liye hum mechanism aur reasoning samjhenge."


def generate_seed_answer(
    question: str, subject: str, level: str, language: Language
) -> ProviderResponse:
    """Produce a deterministic seed answer for the given inputs."""
    started = time.perf_counter()
    topic = question.strip().rstrip("?") or "your question"

    text = (
        f"{_SEED_NOTE}\n\n"
        "### Simple Hinglish Explanation\n"
        f"Tumne {subject} se related sawaal pucha: \"{topic}\". "
        f"{_level_hint(level)} Live model available hone par yahan ek proper, "
        "concept-wise explanation milega jo tumhare level ke hisaab se hoga.\n\n"
        "### One Practical Example\n"
        "Example ke liye socho tumhare paas ek real dataset hai aur tum uska "
        "behaviour samajhna chahte ho. Jab live model on hoga, wo tumhare exact "
        "sawaal ke liye ek concrete example dega.\n\n"
        "### One Common Mistake\n"
        "Common mistake ye hoti hai ki students sirf definition yaad karte hain "
        "aur concept ka intuition nahi samajhte. (Seed mode mein detailed "
        "mistake live model se aayegi.)\n\n"
        "### One Practice Question\n"
        f"{subject} ke is topic par ek short practice question live mode mein "
        "milega. Tab tak apne notes se ek question khud banao aur solve karo."
    )
    latency_ms = int((time.perf_counter() - started) * 1000)
    return ProviderResponse(
        text=text,
        provider="seed",
        model_name="seed-demo",
        latency_ms=latency_ms,
        input_tokens=None,
        output_tokens=None,
        estimated_cost=0.0,
        finish_reason="seed",
        raw={"note": "offline fallback"},
    )
