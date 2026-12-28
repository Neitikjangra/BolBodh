"""Offline evaluation pipeline.

Runs every question in the held-out evaluation set through the *real* prompt
builder, router and output validator, then aggregates honest metrics and writes
an artefact JSON to ``<settings.eval_results_path>/latest_summary.json``.

Usage::

    python -m evaluation.evaluate                       # default dataset + auto mode
    python -m evaluation.evaluate --limit 20 --mode seed
    python -m evaluation.evaluate --mode live --no-db

Principles
----------
* Provider not configured + ``--mode live`` -> print a clear message and exit
  non-zero **without** writing fake numbers.
* ``--mode auto`` may fall back to the offline *seed* answer; when it does, that
  is recorded in ``notes`` and the answers are explicitly labelled ``seed``.
* Correctness / naturalness come from a human-scores file. When absent they are
  reported as ``None`` (pending) rather than invented.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

# Allow running as a bare module / script from the repo root.
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai.language_detector import detect_language  # noqa: E402
from ai.model_router import live_provider_status, route  # noqa: E402
from ai.output_validator import validate_answer  # noqa: E402
from ai.prompt_builder import build_prompt  # noqa: E402
from backend.core.config import settings  # noqa: E402
from backend.core.constants import Language, ModelMode  # noqa: E402
from backend.core.exceptions import ProviderError  # noqa: E402
from evaluation import metrics  # noqa: E402
from evaluation.human_rubric import HumanScoreSummary, load_human_scores  # noqa: E402

_MODES = ("live", "auto", "seed")


# ---------------------------------------------------------------------------
# Dataset loading
# ---------------------------------------------------------------------------
def load_dataset(path: Path, limit: Optional[int] = None) -> List[dict]:
    """Load a JSONL evaluation dataset.

    Blank lines are skipped. Raises :class:`FileNotFoundError` when the file is
    missing so the caller can exit with a clear message.
    """
    if not path.exists():
        raise FileNotFoundError(f"Evaluation dataset not found: {path}")
    records: List[dict] = []
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            records.append(json.loads(line))
            if limit is not None and len(records) >= limit:
                break
    return records


def _resolve_language(item: dict) -> Language:
    """Resolve an item's language, falling back to runtime detection."""
    raw = item.get("language")
    if isinstance(raw, str):
        try:
            return Language(raw)
        except ValueError:
            pass
    return detect_language(str(item.get("question", "")))


def dataset_version(records: List[dict]) -> str:
    """Derive a stable dataset version string from the loaded records."""
    digest = hashlib.sha256()
    for item in records:
        digest.update(str(item.get("id", "")).encode("utf-8"))
        digest.update(str(item.get("question", "")).encode("utf-8"))
    return f"heldout-{len(records)}q-{digest.hexdigest()[:8]}"


# ---------------------------------------------------------------------------
# Per-item evaluation
# ---------------------------------------------------------------------------
def evaluate_item(item: dict, mode: str) -> dict:
    """Run a single item through build_prompt -> route -> validate_answer.

    Raises:
        ProviderError: propagated from the router (e.g. live provider failure).
    """
    question = str(item.get("question", "")).strip()
    subject = str(item.get("subject", "Other"))
    level = str(item.get("level", "Beginner"))
    language = _resolve_language(item)
    expected_terms = [str(t) for t in (item.get("expected_terms") or [])]

    built = build_prompt(question, subject, level, language)
    result = route(
        system_prompt=built.system,
        user_prompt=built.user,
        question=question,
        subject=subject,
        level=level,
        language=language,
        requested_mode=mode,
    )
    response = result.response
    validation = validate_answer(response.text, expected_terms=expected_terms or None)

    return {
        "id": str(item.get("id", "")) or question[:24],
        "subject": subject,
        "level": level,
        "language": language.value,
        "mode": result.mode.value,
        "format_ok": bool(validation.format_ok),
        "missing_sections": list(validation.missing_sections),
        "hinglish_ratio": validation.hinglish_ratio,
        "expected_term_ok": metrics.term_present(response.text, expected_terms),
        "latency_ms": int(response.latency_ms),
        "input_tokens": response.input_tokens,
        "output_tokens": response.output_tokens,
        "total_tokens": response.total_tokens,
        "cost": response.estimated_cost,
        "answer_chars": len(response.text or ""),
        "provider": response.provider,
        "model_name": response.model_name,
        # Internal, aggregation-only fields (never serialised to the artefact).
        "_answer_text": response.text or "",
        "_expected_terms": expected_terms,
    }


# ---------------------------------------------------------------------------
# Aggregation
# ---------------------------------------------------------------------------
def _breakdown(
    results: List[dict], key: str, human: Optional[HumanScoreSummary]
) -> List[dict]:
    """Build a per-``key`` (subject/level) breakdown of adherence + scores."""
    by_q = human.by_question() if human else {}
    groups: Dict[str, List[dict]] = {}
    for item in results:
        groups.setdefault(str(item.get(key, "?")), []).append(item)

    rows: List[dict] = []
    for label in sorted(groups):
        rows_items = groups[label]
        correctness_vals = [
            by_q[it["id"]].correctness for it in rows_items if it["id"] in by_q
        ]
        naturalness_vals = [
            by_q[it["id"]].naturalness for it in rows_items if it["id"] in by_q
        ]
        rows.append(
            {
                "label": label,
                "correctness": metrics.answer_correctness(correctness_vals),
                "naturalness": metrics.hinglish_naturalness(naturalness_vals),
                "format_follow_rate": metrics.format_follow_rate(
                    [it["format_ok"] for it in rows_items]
                ),
                "n": len(rows_items),
            }
        )
    return rows


def _sum_tokens(results: List[dict], field: str) -> Optional[int]:
    values = [it[field] for it in results if it.get(field) is not None]
    return int(sum(values)) if values else None


def _db_feedback_satisfaction() -> Optional[float]:
    """Read real thumbs-up/down counts from the DB, or ``None`` if unavailable."""
    try:
        from sqlalchemy import func, select

        from backend.database.session import get_session_factory
        from backend.models import Feedback

        factory = get_session_factory()
        with factory() as session:
            thumbs_up = int(
                session.execute(
                    select(func.count(Feedback.id)).where(Feedback.rating == 1)
                ).scalar_one()
                or 0
            )
            thumbs_down = int(
                session.execute(
                    select(func.count(Feedback.id)).where(Feedback.rating == -1)
                ).scalar_one()
                or 0
            )
        return metrics.user_satisfaction(thumbs_up, thumbs_down)
    except Exception:
        return None


def build_summary(
    records: List[dict],
    results: List[dict],
    failures: List[dict],
    human: Optional[HumanScoreSummary],
    mode: str,
    notes: List[str],
    user_satisfaction: Optional[float],
) -> dict:
    """Assemble the evaluation artefact dictionary."""
    modes = Counter(it["mode"] for it in results)
    latency_values = [it["latency_ms"] for it in results]
    latency = metrics.latency_summary(latency_values)

    summary: Dict[str, Any] = {
        "dataset_version": dataset_version(records),
        "evaluated_answers": len(results),
        "n": len(results),
        "evaluation_date": datetime.now(timezone.utc).isoformat(),
        "requested_mode": mode,
        "metrics": {
            "answer_correctness": human.correctness_avg if human else None,
            "hinglish_naturalness": human.naturalness_avg if human else None,
            "format_follow_rate": metrics.format_follow_rate(
                [it["format_ok"] for it in results]
            ),
            "technical_term_accuracy": metrics.technical_term_accuracy(
                [(it.get("_answer_text", ""), it.get("_expected_terms", [])) for it in results]
            ),
            "user_satisfaction": user_satisfaction,
            "latency_p50_ms": latency.p50,
            "latency_p95_ms": latency.p95,
            "cost_per_answer": metrics.cost_per_answer(
                [it.get("cost") for it in results]
            ),
        },
        "by_subject": _breakdown(results, "subject", human),
        "by_level": _breakdown(results, "level", human),
        "token_usage": {
            "input_tokens": _sum_tokens(results, "input_tokens"),
            "output_tokens": _sum_tokens(results, "output_tokens"),
            "total_tokens": _sum_tokens(results, "total_tokens"),
        },
        "model_mode_counts": dict(modes),
        "notes": list(notes),
    }

    if failures:
        summary["failed_answers"] = len(failures)
    return summary


# ---------------------------------------------------------------------------
# Persistence
# ---------------------------------------------------------------------------
def write_summary(summary: dict) -> Path:
    """Write the summary artefact JSON and return its path."""
    out_dir = Path(settings.eval_results_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "latest_summary.json"
    out_path.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return out_path


def persist_metrics(summary: dict, notes: List[str]) -> None:
    """Persist numeric metrics to the ``evaluation_results`` table when possible.

    Never raises: if the database is unavailable, a note is appended instead.
    """
    try:
        from backend.database.session import get_session_factory
        from backend.models import EvaluationResult
    except Exception as exc:  # import guard
        notes.append(f"DB persistence skipped (import failed): {exc}")
        return

    try:
        factory = get_session_factory()
    except Exception as exc:
        notes.append(f"DB persistence skipped (database not configured): {exc}")
        return

    status = live_provider_status()
    model_version = status.get("model") or status.get("provider") or "unknown"
    dataset_ver = summary.get("dataset_version", "unknown")

    try:
        with factory() as session:
            for name, value in summary.get("metrics", {}).items():
                if not isinstance(value, (int, float)):
                    continue
                session.add(
                    EvaluationResult(
                        dataset_version=dataset_ver,
                        model_version=str(model_version),
                        metric_name=name,
                        metric_value=float(value),
                    )
                )
            session.commit()
        notes.append("Metrics persisted to the evaluation_results table.")
    except Exception as exc:
        notes.append(f"DB persistence failed (ignored): {exc}")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Run the held-out evaluation pipeline and write a summary artefact."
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
        default="auto",
        help="Routing mode: live | auto | seed (default: auto).",
    )
    parser.add_argument(
        "--no-db", action="store_true", help="Skip database persistence."
    )
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    """Entry point. Returns a process exit code."""
    args = parse_args(argv)
    notes: List[str] = []

    mode = args.mode
    provider = live_provider_status()

    if mode == "live" and not provider.get("configured"):
        print(
            "ERROR: --mode live was requested but no model provider is configured "
            "(set GEMINI_API_KEY or the OpenAI-compatible provider).\n"
            "Nothing was written. Re-run with --mode auto or --mode seed for an "
            "offline format/latency measurement.",
            file=sys.stderr,
        )
        return 3

    dataset_path = Path(args.dataset)
    try:
        records = load_dataset(dataset_path, args.limit)
    except FileNotFoundError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except (json.JSONDecodeError, OSError) as exc:
        print(f"ERROR: could not read dataset: {exc}", file=sys.stderr)
        return 2

    if not records:
        print("ERROR: dataset is empty.", file=sys.stderr)
        return 2

    if not provider.get("configured"):
        notes.append(
            "Live model provider is not configured; answers use the offline seed "
            "fallback (mode=seed). Format adherence and latency are still measured."
        )

    results: List[dict] = []
    failures: List[dict] = []
    for item in records:
        try:
            results.append(evaluate_item(item, mode))
        except ProviderError as exc:
            failures.append({"id": item.get("id"), "error": str(exc)})

    if failures:
        notes.append(
            f"{len(failures)} answer(s) could not be produced and were excluded "
            "from the metrics (no fabricated values)."
        )

    human = load_human_scores()
    if human is None:
        notes.append(
            "No human-scores file found; answer_correctness and hinglish_naturalness "
            "are pending (None). Add evaluation/results/human_scores.csv to score."
        )
    else:
        notes.append(
            f"Human scores loaded for {human.n} answer(s) "
            f"from evaluators: {', '.join(human.evaluators) or 'unspecified'}."
        )

    used_seed = any(it["mode"] == ModelMode.SEED.value for it in results)
    if used_seed:
        notes.append(
            "Some or all answers were produced by the SEED fallback (offline), "
            "not a live model."
        )

    user_satisfaction = None if args.no_db else _db_feedback_satisfaction()
    if user_satisfaction is None:
        notes.append(
            "user_satisfaction is pending: no thumbs-up/down feedback available."
        )

    summary = build_summary(
        records, results, failures, human, mode, notes, user_satisfaction
    )
    out_path = write_summary(summary)

    if not args.no_db:
        persist_metrics(summary, summary["notes"])
        # Persist notes may have grown; rewrite so the artefact stays in sync.
        out_path = write_summary(summary)

    metric_line = ", ".join(
        f"{k}={v}" for k, v in summary["metrics"].items()
    )
    print(f"Evaluated {len(results)}/{len(records)} answers -> {out_path}")
    print(f"metrics: {metric_line}")
    print(f"model_mode_counts: {summary['model_mode_counts']}")
    for note in summary["notes"]:
        print(f"note: {note}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
