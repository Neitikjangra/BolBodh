"""Language detection for student questions.

Detects whether a question is written in English, Hindi (Devanagari), Hinglish
(romanised Hindi mixed with English) or a general mix. Detection is heuristic
and dependency-free so it runs instantly and offline; it is used to steer the
prompt builder, not to gate requests.
"""

from __future__ import annotations

import re

from backend.core.constants import Language

# Unicode block for Devanagari.
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_WORD_RE = re.compile(r"[A-Za-z']+")

# Common romanised Hindi function words that signal Hinglish.
_HINDI_ROMAN_MARKERS = {
    "bhai", "kya", "hai", "hain", "hota", "hoti", "hote", "toh", "to", "nahi",
    "kaise", "kyun", "kyu", "kyunki", "matlab", "samjhao", "samjha", "samjhaao",
    "karo", "kar", "karta", "karti", "mein", "main", "ka", "ki", "ke", "aur",
    "ya", "se", "ko", "ek", "ye", "yeh", "wo", "woh", "bahut", "zyada",
    "thoda", "accha", "acha", "batao", "bata", "raha", "rahi", "rahe", "chahiye",
    "wala", "wali", "wale", "krna", "karna", "kro", "kuch", "sab", "koi", "phir",
    "lekin", "par", "bhi", "hi", "na", "kab", "kahan", "kaun", "kitna", "aisa",
    "aise", "jaise", "warna", "sakte", "sakta", "sakti", "padega", "hoga", "hogi",
    "diya", "liye", "tarah", "saath", "abhi", "ab", "kal", "aaj", "hamesha",
}


def _tokens(text: str) -> list[str]:
    return [token.lower() for token in _WORD_RE.findall(text)]


def detect_language(text: str) -> Language:
    """Return the detected :class:`Language` for ``text``.

    Rules (in priority order):
    1. Devanagari present together with latin letters -> MIXED.
    2. Devanagari present alone -> HINDI.
    3. Latin text where >= 2 tokens are romanised Hindi markers -> HINGLISH.
    4. Otherwise -> ENGLISH.
    """
    if not text or not text.strip():
        return Language.ENGLISH

    has_devanagari = bool(_DEVANAGARI_RE.search(text))
    tokens = _tokens(text)
    hindi_marker_count = sum(1 for token in tokens if token in _HINDI_ROMAN_MARKERS)
    latin_token_count = len(tokens)

    if has_devanagari:
        # Latin tokens alongside Devanagari indicates a mixed script message.
        return Language.MIXED if latin_token_count > 0 else Language.HINDI

    if latin_token_count == 0:
        return Language.ENGLISH

    if hindi_marker_count >= 2:
        return Language.HINGLISH

    # A single marker word is a weak signal but still leans Hinglish.
    if hindi_marker_count == 1 and latin_token_count <= 3:
        return Language.HINGLISH

    return Language.ENGLISH


def hinglish_ratio(text: str) -> float:
    """Fraction of tokens that are romanised Hindi markers (0.0 - 1.0).

    Used by the output validator to check that an answer is genuinely Hinglish
    rather than pure formal English.
    """
    tokens = _tokens(text)
    if not tokens:
        return 0.0
    hindi_marker_count = sum(1 for token in tokens if token in _HINDI_ROMAN_MARKERS)
    return hindi_marker_count / len(tokens)
