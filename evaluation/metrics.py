"""Pure metric helpers for the evaluation pipeline.

Every function here is dependency-free (stdlib only) and side-effect free so it
can run inside the core requirements without pandas/numpy.

Design notes
------------
* ``format_follow_rate`` and the latency helpers are computed *automatically*
  from pipeline runs (they only need the raw answer text / timings).
* ``answer_correctness`` and ``hinglish_naturalness`` are derived from a
  *human-scoring* file (see :mod:`evaluation.human_rubric`); when no human scores
  exist the helpers return ``None`` rather than inventing numbers.
* ``user_satisfaction`` is derived from real thumbs-up / thumbs-down feedback.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Iterable, Optional, Sequence, Tuple


# ---------------------------------------------------------------------------
# Generic helpers
# ---------------------------------------------------------------------------
def mean(values: Sequence[float]) -> Optional[float]:
    """Return the arithmetic mean rounded to 4 dp, or ``None`` when empty."""
    cleaned = [float(v) for v in values if v is not None]
    if not cleaned:
        return None
    return round(sum(cleaned) / len(cleaned), 4)


def percentile(values: Sequence[float], pct: float) -> Optional[float]:
    """Return the ``pct`` percentile of ``values`` using linear interpolation.

    This mirrors common dashboard conventions (and the interpolation used by
    ``backend.services.metrics_service``) without pulling in numpy.

    Args:
        values: numeric samples (``None`` values are ignored).
        pct: percentile in the range ``0``-``100`` (e.g. ``50``, ``95``).

    Returns:
        The interpolated percentile rounded to 2 dp, or ``None`` when empty.
    """
    cleaned = sorted(float(v) for v in values if v is not None)
    if not cleaned:
        return None
    if len(cleaned) == 1:
        return round(cleaned[0], 2)
    rank = (pct / 100.0) * (len(cleaned) - 1)
    lower = int(rank)
    upper = min(lower + 1, len(cleaned) - 1)
    fraction = rank - lower
    interpolated = cleaned[lower] + (cleaned[upper] - cleaned[lower]) * fraction
    return round(interpolated, 2)


# ---------------------------------------------------------------------------
# Latency
# ---------------------------------------------------------------------------
@dataclass
class LatencySummary:
    """Latency summary in milliseconds for a batch of answers."""

    p50: Optional[float] = None
    p95: Optional[float] = None
    average: Optional[float] = None
    samples: int = 0

    def to_dict(self) -> dict:
        """Return the summary as a plain dict (JSON-serialisable)."""
        return asdict(self)


def latency_summary(values: Sequence[float]) -> LatencySummary:
    """Compute p50/p95/average latency (ms) for a batch of samples."""
    cleaned = [float(v) for v in values if v is not None]
    return LatencySummary(
        p50=percentile(cleaned, 50),
        p95=percentile(cleaned, 95),
        average=mean(cleaned),
        samples=len(cleaned),
    )


def latency_p50(values: Sequence[float]) -> Optional[float]:
    """Return the median (p50) latency in milliseconds."""
    return percentile(values, 50)


def latency_p95(values: Sequence[float]) -> Optional[float]:
    """Return the 95th-percentile latency in milliseconds."""
    return percentile(values, 95)


# ---------------------------------------------------------------------------
# Format adherence
# ---------------------------------------------------------------------------
def format_follow_rate(format_flags: Sequence[bool]) -> Optional[float]:
    """Fraction of answers that contain all four mandatory sections.

    Args:
        format_flags: one boolean per answer (``True`` when the format is valid,
            typically ``ValidationResult.format_ok``).

    Returns:
        A ratio in ``[0, 1]`` rounded to 4 dp, or ``None`` when there are no
        samples.
    """
    flags = [bool(f) for f in format_flags]
    if not flags:
        return None
    return round(sum(1 for f in flags if f) / len(flags), 4)


# ---------------------------------------------------------------------------
# Technical-term accuracy
# ---------------------------------------------------------------------------
def term_present(answer_text: str, terms: Sequence[str]) -> Optional[bool]:
    """Return whether every expected term appears in ``answer_text``.

    Returns ``None`` when ``terms`` is empty so the caller can exclude the item
    from the denominator instead of skewing the score.
    """
    wanted = [t.strip().lower() for t in terms if t and t.strip()]
    if not wanted:
        return None
    lowered = (answer_text or "").lower()
    return all(term in lowered for term in wanted)


def technical_term_accuracy(
    items: Sequence[Tuple[str, Sequence[str]]]
) -> Optional[float]:
    """Fraction of answers that contain *all* of their expected terms.

    Args:
        items: ``(answer_text, expected_terms)`` pairs. Items with an empty
            ``expected_terms`` list are ignored.

    Returns:
        A ratio in ``[0, 1]`` rounded to 4 dp, or ``None`` when no item declared
        expected terms.
    """
    checks = [term_present(text, terms) for text, terms in items]
    decided = [c for c in checks if c is not None]
    if not decided:
        return None
    return round(sum(1 for c in decided if c) / len(decided), 4)


# ---------------------------------------------------------------------------
# Human-scored metrics
# ---------------------------------------------------------------------------
def answer_correctness(scores: Sequence[float]) -> Optional[float]:
    """Average 1-5 human *correctness* score, or ``None`` when unscored."""
    return mean(scores)


def hinglish_naturalness(scores: Sequence[float]) -> Optional[float]:
    """Average 1-5 human *Hinglish naturalness* score, or ``None`` when unscored."""
    return mean(scores)


# ---------------------------------------------------------------------------
# Satisfaction & cost
# ---------------------------------------------------------------------------
def user_satisfaction(thumbs_up: int, thumbs_down: int) -> Optional[float]:
    """Satisfaction rate = thumbs_up / (thumbs_up + thumbs_down).

    Returns ``None`` when there is no feedback to base the rate on.
    """
    rated = max(0, int(thumbs_up)) + max(0, int(thumbs_down))
    if rated == 0:
        return None
    return round(max(0, int(thumbs_up)) / rated, 4)


def cost_per_answer(costs: Iterable[Optional[float]]) -> Optional[float]:
    """Mean estimated cost per answer (USD), or ``None`` when unavailable.

    ``None`` cost values (e.g. providers that do not report usage) are ignored
    so they do not drag the average toward zero.
    """
    cleaned = [float(c) for c in costs if c is not None]
    if not cleaned:
        return None
    return round(sum(cleaned) / len(cleaned), 6)
