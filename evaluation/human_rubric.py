"""Human scoring rubric and human-scores loader.

Two dimensions of every answer are scored by a human evaluator on a 1-5 scale:

* **Answer correctness**
* **Hinglish naturalness**

Scores live in a CSV file (default
``evaluation/results/human_scores.csv``) with columns
``question_id,correctness,naturalness,evaluator``.

The loader returns ``None`` when the file does not exist; it never invents
scores. This is deliberate: fabricated evaluation numbers are worse than an
honest "pending".
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional

from backend.core.config import settings

# ---------------------------------------------------------------------------
# Rubric text - the exact wording used for human scoring.
# ---------------------------------------------------------------------------
CORRECTNESS_RUBRIC: dict[int, str] = {
    1: "Incorrect",
    2: "Major conceptual errors",
    3: "Partially correct",
    4: "Correct with minor omissions",
    5: "Fully correct and clear",
}

NATURALNESS_RUBRIC: dict[int, str] = {
    1: "Unnatural",
    2: "Mostly awkward",
    3: "Understandable but inconsistent",
    4: "Natural Hinglish",
    5: "Very natural and conversational",
}

_RUBRIC_DESCRIPTIONS: dict[str, str] = {
    "correctness": "Answer correctness (is the concept right and complete?)",
    "naturalness": "Hinglish naturalness (does it read like a real tutor?)",
}


def rubric_text() -> str:
    """Return the full rubric as a human-readable multi-line string."""
    lines: List[str] = []
    for key, rubric in (
        ("correctness", CORRECTNESS_RUBRIC),
        ("naturalness", NATURALNESS_RUBRIC),
    ):
        lines.append(_RUBRIC_DESCRIPTIONS[key])
        for score in sorted(rubric):
            lines.append(f"  {score} = {rubric[score]}")
        lines.append("")
    return "\n".join(lines).strip()


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class HumanScore:
    """A single human evaluation of one answer."""

    question_id: str
    correctness: float
    naturalness: float
    evaluator: str = ""


@dataclass
class HumanScoreSummary:
    """Aggregated human scores plus the per-question detail."""

    n: int
    correctness_avg: Optional[float]
    naturalness_avg: Optional[float]
    evaluators: List[str] = field(default_factory=list)
    scores: List[HumanScore] = field(default_factory=list)

    def by_question(self) -> dict[str, HumanScore]:
        """Return the scores keyed by ``question_id`` (last one wins)."""
        return {score.question_id: score for score in self.scores}


# ---------------------------------------------------------------------------
# Loader
# ---------------------------------------------------------------------------
def default_scores_path() -> Path:
    """Return the default human-scores CSV path."""
    return Path(settings.eval_results_path) / "human_scores.csv"


def _to_float(value: str) -> Optional[float]:
    try:
        return float(str(value).strip())
    except (TypeError, ValueError):
        return None


def load_human_scores(path: Optional[Path] = None) -> Optional[HumanScoreSummary]:
    """Load and aggregate a human-scores CSV.

    Args:
        path: CSV location. Defaults to
            ``<settings.eval_results_path>/human_scores.csv``.

    Returns:
        A :class:`HumanScoreSummary`, or ``None`` when the file is missing or
        contains no usable rows. Missing input is never turned into a score.
    """
    resolved = Path(path) if path is not None else default_scores_path()
    if not resolved.exists():
        return None

    scores: List[HumanScore] = []
    evaluators: List[str] = []
    try:
        with resolved.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                question_id = (row.get("question_id") or "").strip()
                correctness = _to_float(row.get("correctness", ""))
                naturalness = _to_float(row.get("naturalness", ""))
                if not question_id or correctness is None or naturalness is None:
                    continue
                evaluator = (row.get("evaluator") or "").strip()
                if evaluator and evaluator not in evaluators:
                    evaluators.append(evaluator)
                scores.append(
                    HumanScore(
                        question_id=question_id,
                        correctness=correctness,
                        naturalness=naturalness,
                        evaluator=evaluator,
                    )
                )
    except (OSError, csv.Error):
        return None

    if not scores:
        return None

    correctness_avg = round(
        sum(s.correctness for s in scores) / len(scores), 4
    )
    naturalness_avg = round(
        sum(s.naturalness for s in scores) / len(scores), 4
    )
    return HumanScoreSummary(
        n=len(scores),
        correctness_avg=correctness_avg,
        naturalness_avg=naturalness_avg,
        evaluators=evaluators,
        scores=scores,
    )


def is_configured(path: Optional[Path] = None) -> bool:
    """Whether a human-scores file currently exists."""
    resolved = Path(path) if path is not None else default_scores_path()
    return resolved.exists()
