"""Dataset build pipeline for the Hinglish AI Learning Assistant.

This script only ever *transforms* data that is provided to it - it never
invents academic answers.

Subcommands
-----------
* ``create``  - normalise a raw source JSONL into schema-conformant records.
* ``clean``   - drop invalid records and normalise whitespace/labels.
* ``dedupe``  - remove exact and near-duplicate questions.
* ``split``   - deterministically split into train/validation/test JSONL.
* ``stats``   - print counts by subject / level / language.
* ``export``  - concatenate one or more JSONL files into a single output file.

A ``--stats`` flag is also accepted by ``create``, ``clean``, ``dedupe`` and
``split`` to print statistics after writing.

Examples
--------
    python scripts/build_dataset.py create --source dataset/raw/source.jsonl
    python scripts/build_dataset.py clean --in dataset/processed/dataset.jsonl --stats
    python scripts/build_dataset.py dedupe --in dataset/processed/clean.jsonl --out dataset/processed/deduped.jsonl
    python scripts/build_dataset.py split --in dataset/processed/deduped.jsonl --seed 42
    python scripts/build_dataset.py stats --in dataset/processed/deduped.jsonl
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import sys
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

# Allow running as a bare script from the repo root.
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ai.language_detector import detect_language  # noqa: E402
from backend.core.constants import (  # noqa: E402
    ANSWER_SECTIONS,
    STUDENT_LEVELS,
    SUBJECTS,
    Language,
)

DEFAULT_SOURCE = ROOT / "dataset" / "raw" / "source.jsonl"
DEFAULT_PROCESSED = ROOT / "dataset" / "processed" / "dataset.jsonl"
DEFAULT_SPLIT_DIR = ROOT / "dataset"

_LANGUAGES = {lang.value for lang in Language}
_WHITESPACE_RE = re.compile(r"\s+")
_PUNCT_RE = re.compile(r"[^a-z0-9\s]+")


# ---------------------------------------------------------------------------
# IO helpers
# ---------------------------------------------------------------------------
def read_jsonl(path: Path) -> Tuple[List[dict], int]:
    """Read a JSONL file, returning ``(records, skipped_lines)``."""
    records: List[dict] = []
    skipped = 0
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                skipped += 1
                continue
            if isinstance(obj, dict):
                records.append(obj)
            else:
                skipped += 1
    return records, skipped


def write_jsonl(path: Path, records: Iterable[dict]) -> int:
    """Write ``records`` as JSONL (UTF-8) and return the count written."""
    path.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with path.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
            count += 1
    return count


# ---------------------------------------------------------------------------
# Normalisation / validation
# ---------------------------------------------------------------------------
def normalize_text(value: object) -> str:
    """Collapse all whitespace in ``value`` and strip the result."""
    return _WHITESPACE_RE.sub(" ", str(value or "")).strip()


def normalize_question(text: str) -> str:
    """Return a comparison key for near-duplicate detection."""
    lowered = normalize_text(text).lower()
    return _PUNCT_RE.sub("", lowered).strip()


def normalize_record(record: dict) -> dict:
    """Return a schema-conformant copy of ``record``.

    Subject/level are preserved as provided (empty when missing) so that
    :func:`validate_record` can reject genuinely unlabelled records instead of
    silently inventing a label. Language is derived from the question when it is
    missing/invalid (detection is not fabrication).
    """
    question = normalize_text(record.get("question"))
    subject = normalize_text(record.get("subject"))
    level = normalize_text(record.get("level"))

    language = normalize_text(record.get("language"))
    if language not in _LANGUAGES:
        language = detect_language(question).value

    terms = record.get("terms")
    if not isinstance(terms, list):
        terms = []
    terms = [normalize_text(t) for t in terms if normalize_text(t)]

    normalised: dict = {
        "question": question,
        "subject": subject,
        "level": level,
        "language": language,
        "terms": terms,
    }
    if record.get("id"):
        normalised["id"] = str(record["id"])
    answer = record.get("answer")
    if isinstance(answer, dict):
        normalised["answer"] = {
            section: normalize_text(answer.get(section)) for section in ANSWER_SECTIONS
        }
    for field in ("source", "provenance", "license"):
        if record.get(field):
            normalised[field] = normalize_text(record[field])
    return normalised


def validate_record(record: dict) -> Tuple[bool, str]:
    """Return ``(is_valid, reason)`` for a normalised record."""
    question = normalize_text(record.get("question"))
    if len(question) < 3:
        return False, "question missing or too short"
    if normalize_text(record.get("subject")) not in SUBJECTS:
        return False, "unsupported subject"
    if normalize_text(record.get("level")) not in STUDENT_LEVELS:
        return False, "unsupported level"
    language = normalize_text(record.get("language"))
    if language and language not in _LANGUAGES:
        return False, "unsupported language"
    answer = record.get("answer")
    if answer is not None:
        if not isinstance(answer, dict):
            return False, "answer must be an object"
        for section in ANSWER_SECTIONS:
            if not normalize_text(answer.get(section)):
                return False, f"answer.{section} is empty"
    return True, ""


# ---------------------------------------------------------------------------
# Statistics
# ---------------------------------------------------------------------------
def compute_stats(records: List[dict]) -> dict:
    """Return counts by subject / level / language plus totals."""
    return {
        "total": len(records),
        "with_answer": sum(1 for r in records if isinstance(r.get("answer"), dict)),
        "by_subject": dict(sorted(Counter(r.get("subject", "?") for r in records).items())),
        "by_level": dict(sorted(Counter(r.get("level", "?") for r in records).items())),
        "by_language": dict(
            sorted(Counter(r.get("language", "?") for r in records).items())
        ),
    }


def print_stats(records: List[dict]) -> None:
    """Pretty-print dataset statistics."""
    stats = compute_stats(records)
    print(f"total records      : {stats['total']}")
    print(f"with answers       : {stats['with_answer']}")
    print("by subject:")
    for label, count in stats["by_subject"].items():
        print(f"  {label:<28}: {count}")
    print("by level:")
    for label, count in stats["by_level"].items():
        print(f"  {label:<28}: {count}")
    print("by language:")
    for label, count in stats["by_language"].items():
        print(f"  {label:<28}: {count}")


# ---------------------------------------------------------------------------
# Transformations
# ---------------------------------------------------------------------------
def create_records(source: Path) -> Tuple[List[dict], int]:
    """Normalise a raw source file into records (does not validate)."""
    records, skipped = read_jsonl(source)
    return [normalize_record(r) for r in records], skipped


def clean_records(records: List[dict]) -> Tuple[List[dict], List[str]]:
    """Normalise and drop invalid records. Returns ``(kept, reasons)``."""
    kept: List[dict] = []
    reasons: List[str] = []
    for record in records:
        normalised = normalize_record(record)
        ok, reason = validate_record(normalised)
        if ok:
            kept.append(normalised)
        else:
            reasons.append(reason)
    return kept, reasons


def dedupe_records(records: List[dict], threshold: float) -> Tuple[List[dict], int]:
    """Remove exact and near-duplicate questions. Returns ``(kept, removed)``."""
    kept: List[dict] = []
    seen_exact: set[str] = set()
    keys: List[str] = []
    removed = 0
    for record in records:
        key = normalize_question(record.get("question", ""))
        if not key or key in seen_exact:
            removed += 1
            continue
        if any(SequenceMatcher(None, key, other).ratio() >= threshold for other in keys):
            removed += 1
            continue
        seen_exact.add(key)
        keys.append(key)
        kept.append(record)
    return kept, removed


def split_records(
    records: List[dict], seed: int, ratios: Tuple[float, float, float]
) -> Dict[str, List[dict]]:
    """Deterministically split records into train/validation/test."""
    shuffled = list(records)
    random.Random(seed).shuffle(shuffled)
    n = len(shuffled)
    n_train = int(n * ratios[0])
    n_val = int(n * ratios[1])
    train = shuffled[:n_train]
    validation = shuffled[n_train : n_train + n_val]
    test = shuffled[n_train + n_val :]
    return {"train": train, "validation": validation, "test": test}


# ---------------------------------------------------------------------------
# Command handlers
# ---------------------------------------------------------------------------
def _cmd_create(args: argparse.Namespace) -> int:
    source = Path(args.source)
    if not source.exists():
        print(f"ERROR: source not found: {source}", file=sys.stderr)
        return 2
    records, skipped = create_records(source)
    out = Path(args.out)
    written = write_jsonl(out, records)
    print(f"create: wrote {written} record(s) to {out} (skipped {skipped} bad line(s))")
    if args.stats:
        print_stats(records)
    return 0


def _cmd_clean(args: argparse.Namespace) -> int:
    src = Path(args.input)
    if not src.exists():
        print(f"ERROR: input not found: {src}", file=sys.stderr)
        return 2
    records, skipped = read_jsonl(src)
    kept, reasons = clean_records(records)
    out = Path(args.out)
    written = write_jsonl(out, kept)
    print(
        f"clean: kept {written}/{len(records)} record(s) -> {out} "
        f"(dropped {len(reasons)}, skipped {skipped} bad line(s))"
    )
    if reasons:
        print("drop reasons:")
        for reason, count in sorted(Counter(reasons).items()):
            print(f"  {reason}: {count}")
    if args.stats:
        print_stats(kept)
    return 0


def _cmd_dedupe(args: argparse.Namespace) -> int:
    src = Path(args.input)
    if not src.exists():
        print(f"ERROR: input not found: {src}", file=sys.stderr)
        return 2
    records, skipped = read_jsonl(src)
    kept, removed = dedupe_records(records, args.threshold)
    out = Path(args.out)
    written = write_jsonl(out, kept)
    print(
        f"dedupe: kept {written}/{len(records)} record(s) -> {out} "
        f"(removed {removed} duplicate(s), skipped {skipped} bad line(s))"
    )
    if args.stats:
        print_stats(kept)
    return 0


def _cmd_split(args: argparse.Namespace) -> int:
    src = Path(args.input)
    if not src.exists():
        print(f"ERROR: input not found: {src}", file=sys.stderr)
        return 2
    records, skipped = read_jsonl(src)
    ratios = (args.train_ratio, args.val_ratio, args.test_ratio)
    split = split_records(records, args.seed, ratios)
    outdir = Path(args.outdir)
    paths = {
        "train": outdir / "train" / "train.jsonl",
        "validation": outdir / "validation" / "validation.jsonl",
        "test": outdir / "test" / "test.jsonl",
    }
    for name, path in paths.items():
        write_jsonl(path, split[name])
        print(f"split: {name:<10} {len(split[name]):>5} -> {path}")
    print(f"split: seed={args.seed}, skipped {skipped} bad line(s)")
    if args.stats:
        print_stats(records)
    return 0


def _cmd_stats(args: argparse.Namespace) -> int:
    src = Path(args.input)
    if not src.exists():
        print(f"ERROR: input not found: {src}", file=sys.stderr)
        return 2
    records, skipped = read_jsonl(src)
    print_stats(records)
    if skipped:
        print(f"(skipped {skipped} bad line(s))")
    return 0


def _cmd_export(args: argparse.Namespace) -> int:
    total = 0
    collected: List[dict] = []
    for raw_path in args.inputs:
        path = Path(raw_path)
        if not path.exists():
            print(f"ERROR: input not found: {path}", file=sys.stderr)
            return 2
        records, _ = read_jsonl(path)
        collected.extend(records)
    out = Path(args.out)
    total = write_jsonl(out, collected)
    print(f"export: wrote {total} record(s) to {out}")
    return 0


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def build_parser() -> argparse.ArgumentParser:
    """Build the argument parser with all subcommands."""
    parser = argparse.ArgumentParser(
        description="Build the training/eval dataset (transforms provided data only)."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    def add_stats(p: argparse.ArgumentParser) -> None:
        p.add_argument(
            "--stats", action="store_true", help="Print dataset statistics after writing."
        )

    p_create = sub.add_parser("create", help="Normalise a raw source JSONL.")
    p_create.add_argument("--source", default=str(DEFAULT_SOURCE), help="Raw source JSONL.")
    p_create.add_argument("--out", default=str(DEFAULT_PROCESSED), help="Output JSONL.")
    add_stats(p_create)
    p_create.set_defaults(func=_cmd_create)

    p_clean = sub.add_parser("clean", help="Drop invalid records and normalise.")
    p_clean.add_argument("--in", dest="input", default=str(DEFAULT_PROCESSED), help="Input JSONL.")
    p_clean.add_argument("--out", default=str(DEFAULT_PROCESSED.with_name("clean.jsonl")))
    add_stats(p_clean)
    p_clean.set_defaults(func=_cmd_clean)

    p_dedupe = sub.add_parser("dedupe", help="Remove exact + near-duplicate questions.")
    p_dedupe.add_argument("--in", dest="input", default=str(DEFAULT_PROCESSED.with_name("clean.jsonl")))
    p_dedupe.add_argument("--out", default=str(DEFAULT_PROCESSED.with_name("deduped.jsonl")))
    p_dedupe.add_argument(
        "--threshold", type=float, default=0.9, help="Near-duplicate similarity (0-1)."
    )
    add_stats(p_dedupe)
    p_dedupe.set_defaults(func=_cmd_dedupe)

    p_split = sub.add_parser("split", help="Split into train/validation/test JSONL.")
    p_split.add_argument("--in", dest="input", default=str(DEFAULT_PROCESSED.with_name("deduped.jsonl")))
    p_split.add_argument("--outdir", default=str(DEFAULT_SPLIT_DIR))
    p_split.add_argument("--seed", type=int, default=42)
    p_split.add_argument("--train-ratio", type=float, default=0.8)
    p_split.add_argument("--val-ratio", type=float, default=0.1)
    p_split.add_argument("--test-ratio", type=float, default=0.1)
    add_stats(p_split)
    p_split.set_defaults(func=_cmd_split)

    p_stats = sub.add_parser("stats", help="Print counts by subject/level/language.")
    p_stats.add_argument("--in", dest="input", default=str(DEFAULT_PROCESSED))
    p_stats.set_defaults(func=_cmd_stats)

    p_export = sub.add_parser("export", help="Concatenate JSONL files into one.")
    p_export.add_argument("inputs", nargs="+", help="Input JSONL file(s).")
    p_export.add_argument("--out", required=True, help="Output JSONL file.")
    p_export.set_defaults(func=_cmd_export)

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    """Entry point. Returns a process exit code."""
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
