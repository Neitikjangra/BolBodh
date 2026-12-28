"""Ablation study over prompt / checkpoint configurations.

Four configurations are compared on the **same** held-out questions:

* **A. Base model only** - a minimal plain prompt, *no* Hinglish/four-section
  instruction.
* **B. Base model + Hinglish prompt** - the real :func:`ai.prompt_builder.build_prompt`
  pipeline.
* **C. Fine-tuned model** - *pending* (no trained checkpoint exists).
* **D. Fine-tuned model + Hinglish prompt** - *pending* (no trained checkpoint).

C and D are always reported as ``pending``; we never invent fine-tuned scores
(``ai.model_router.finetuned_available()`` is ``False`` and there is no
checkpoint). A and B run the real pipeline and report format adherence, latency
and cost; correctness/naturalness come from the human-scores file when present
(``None`` otherwise).

The results are merged into the ``ablation`` key of
``<settings.eval_results_path>/latest_summary.json`` **without** clobbering the
metrics produced by :mod:`evaluation.evaluate`.

Usage::

    python -m evaluation.ablation
    python -m evaluation.ablation --limit 20 --mode live
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai.model_router import finetuned_available, live_provider_status, route  # noqa: E402
from ai.output_validator import validate_answer  # noqa: E402
from ai.prompt_builder import build_prompt  # noqa: E402
from backend.core.config import settings  # noqa: E402
from backend.core.exceptions import ProviderError  # noqa: E402
from evaluation import metrics  # noqa: E402
from evaluation.evaluate import dataset_version, load_dataset  # noqa: E402
from evaluation.human_rubric import HumanScoreSummary, load_human_scores  # noqa: E402

# Config identifiers -> human-readable labels (must stay in this A/B/C/D order).
CONFIG_LABELS: Dict[str, str] = {
    "A": "A. Base model only",
    "B": "B. Base model + Hinglish prompt",
    "C": "C. Fine-tuned model",
    "D": "D. Fine-tuned model + Hinglish prompt",
}

# A deliberately minimal prompt for configuration A (no Hinglish / no format).
PLAIN_SYSTEM = (
    "You are a helpful study assistant for Indian college students. "
    "Answer the student's question clearly and accurately."
)

_MODES = ("live", "auto", "seed")


def _plain_prompt(question: str, **_ignored: object) -> tuple[str, str]:
    """Prompt for configuration A: plain, no Hinglish or format instruction."""
    return PLAIN_SYSTEM, question


def _hinglish_prompt(
    question: str, subject: str, level: str, language, **_ignored: object
) -> tuple[str, str]:
    """Prompt for configuration B: the real Hinglish four-section builder."""
    built = build_prompt(question, subject, level, language)
    return built.system, built.user


def _pending_row() -> dict:
    """A pending ablation row with no fabricated numbers."""
    return {
        "correctness": None,
        "naturalness": None,
        "format_adherence": None,
        "latency_ms": None,
        "cost": None,
        "status": "pending",
    }


def _run_config(
    records: List[dict],
    prompt_fn: Callable[..., tuple[str, str]],
    mode: str,
) -> List[dict]:
    """Run every record through one configuration and return per-item results.

    Items that raise :class:`ProviderError` are skipped (counted by the caller).
    """
    from ai.language_detector import detect_language
    from backend.core.constants import Language

    results: List[dict] = []
    for item in records:
        question = str(item.get("question", "")).strip()
        subject = str(item.get("subject", "Other"))
        level = str(item.get("level", "Beginner"))
        raw_lang = item.get("language")
        try:
            language = Language(raw_lang) if raw_lang else detect_language(question)
        except ValueError:
            language = detect_language(question)

        system_prompt, user_prompt = prompt_fn(question, subject, level, language)
        try:
            routed = route(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                question=question,
                subject=subject,
                level=level,
                language=language,
                requested_mode=mode,
            )
        except ProviderError:
            continue

        validation = validate_answer(routed.response.text)
        results.append(
            {
                "id": str(item.get("id", "")) or question[:24],
                "format_ok": bool(validation.format_ok),
                "latency_ms": int(routed.response.latency_ms),
                "cost": routed.response.estimated_cost,
            }
        )
    return results


def _summarise_config(
    results: List[dict], human: Optional[HumanScoreSummary]
) -> dict:
    """Aggregate one configuration's per-item results into an ablation row."""
    if not results:
        return _pending_row()
    by_q = human.by_question() if human else {}
    correctness_vals = [
        by_q[r["id"]].correctness for r in results if r["id"] in by_q
    ]
    naturalness_vals = [
        by_q[r["id"]].naturalness for r in results if r["id"] in by_q
    ]
    return {
        "correctness": metrics.answer_correctness(correctness_vals),
        "naturalness": metrics.hinglish_naturalness(naturalness_vals),
        "format_adherence": metrics.format_follow_rate(
            [r["format_ok"] for r in results]
        ),
        "latency_ms": metrics.latency_p50([r["latency_ms"] for r in results]),
        "cost": metrics.cost_per_answer([r["cost"] for r in results]),
        "status": "reported",
    }


def _merge_into_summary(ablation: dict, notes: List[str]) -> Path:
    """Merge the ablation block into latest_summary.json without clobbering it."""
    out_dir = Path(settings.eval_results_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "latest_summary.json"

    summary: dict = {}
    if out_path.exists():
        try:
            summary = json.loads(out_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            summary = {}

    summary["ablation"] = ablation
    summary.setdefault("evaluation_date", datetime.now(timezone.utc).isoformat())
    existing_notes = summary.get("notes")
    if not isinstance(existing_notes, list):
        existing_notes = []
    for note in notes:
        if note not in existing_notes:
            existing_notes.append(note)
    summary["notes"] = existing_notes

    out_path.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return out_path


def _print_table(ablation: dict) -> None:
    """Print the ablation results as an aligned table."""
    header = f"{'Config':<40}{'format':>8}{'correct':>9}{'natur':>8}{'p50 ms':>9}{'cost':>10}  status"
    print(header)
    print("-" * len(header))
    for key in ("A", "B", "C", "D"):
        row = ablation.get(key, _pending_row())
        fmt = row.get("format_adherence")
        cor = row.get("correctness")
        nat = row.get("naturalness")
        lat = row.get("latency_ms")
        cost = row.get("cost")

        def _fmt(value: object) -> str:
            return "-" if value is None else f"{value}"

        print(
            f"{CONFIG_LABELS[key]:<40}"
            f"{_fmt(fmt):>8}{_fmt(cor):>9}{_fmt(nat):>8}{_fmt(lat):>9}{_fmt(cost):>10}"
            f"  {row.get('status', 'pending')}"
        )


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Run the A/B/C/D ablation study on the held-out set."
    )
    parser.add_argument(
        "--dataset",
        default=settings.eval_dataset_path,
        help=f"Path to the held-out JSONL (default: {settings.eval_dataset_path}).",
    )
    parser.add_argument(
        "--limit", type=int, default=None, help="Evaluate only the first N questions."
    )
    parser.add_argument(
        "--mode",
        choices=_MODES,
        default="live",
        help="Routing mode for configs A/B: live | auto | seed (default: live).",
    )
    return parser.parse_args(argv)


def run(records: List[dict], mode: str) -> tuple[dict, List[str]]:
    """Compute the ablation block. Returns ``(ablation, notes)``."""
    notes: List[str] = []
    human = load_human_scores()
    if human is None:
        notes.append(
            "Ablation correctness/naturalness are pending: no human-scores file."
        )

    if not finetuned_available():
        notes.append(
            "Fine-tuned configurations C and D are pending: no trained checkpoint "
            "(ai.model_router.finetuned_available() is False)."
        )

    provider = live_provider_status()
    if not provider.get("configured"):
        notes.append(
            "Model provider is not configured: configs A and B could not be run "
            "live. All ablation rows are marked pending."
        )
        ablation = {key: {"configuration": CONFIG_LABELS[key], **_pending_row()} for key in CONFIG_LABELS}
        return ablation, notes

    results_a = _run_config(records, _plain_prompt, mode)
    results_b = _run_config(records, _hinglish_prompt, mode)

    ablation = {
        "A": {"configuration": CONFIG_LABELS["A"], **_summarise_config(results_a, human)},
        "B": {"configuration": CONFIG_LABELS["B"], **_summarise_config(results_b, human)},
        "C": {"configuration": CONFIG_LABELS["C"], **_pending_row()},
        "D": {"configuration": CONFIG_LABELS["D"], **_pending_row()},
    }
    notes.append(
        f"Ablation ran on {len(records)} questions (config A: {len(results_a)} answers, "
        f"config B: {len(results_b)} answers)."
    )
    return ablation, notes


def main(argv: Optional[List[str]] = None) -> int:
    """Entry point. Returns a process exit code."""
    args = parse_args(argv)
    try:
        records = load_dataset(Path(args.dataset), args.limit)
    except (FileNotFoundError, json.JSONDecodeError, OSError) as exc:
        print(f"ERROR: could not read dataset: {exc}", file=sys.stderr)
        return 2
    if not records:
        print("ERROR: dataset is empty.", file=sys.stderr)
        return 2

    ablation, notes = run(records, args.mode)
    out_path = _merge_into_summary(ablation, notes)

    print(f"Ablation on {len(records)} held-out questions (dataset {dataset_version(records)}).")
    _print_table(ablation)
    for note in notes:
        print(f"note: {note}")
    print(f"merged into {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
