"""Apply SQL migrations to the configured Supabase PostgreSQL database.

Usage:
    python scripts/apply_migrations.py            # apply all pending migrations
    python scripts/apply_migrations.py --dry-run  # list files without applying

Migrations are plain ``.sql`` files under ``migrations/`` executed in filename
order. An ``applied_migrations`` ledger prevents re-running the same file.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

# Allow running as a bare script.
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from sqlalchemy import create_engine, text  # noqa: E402

from backend.core.config import settings  # noqa: E402

MIGRATIONS_DIR = ROOT / "migrations"


def _normalise(url: str) -> str:
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql://", 1)
    return url


def _ensure_ledger(connection) -> None:
    connection.execute(
        text(
            """
            create table if not exists applied_migrations (
                name        text primary key,
                applied_at  timestamptz not null default now()
            )
            """
        )
    )


def _applied(connection) -> set[str]:
    rows = connection.execute(text("select name from applied_migrations")).fetchall()
    return {row[0] for row in rows}


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply SQL migrations.")
    parser.add_argument(
        "--dry-run", action="store_true", help="List migrations without applying."
    )
    args = parser.parse_args()

    if not settings.database_configured:
        print("ERROR: SUPABASE_DB_URL is not set. Nothing to do.", file=sys.stderr)
        return 2

    files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    if not files:
        print("No migration files found.")
        return 0

    if args.dry_run:
        for path in files:
            print(f"would apply: {path.name}")
        return 0

    engine = create_engine(_normalise(settings.supabase_db_url), future=True)
    applied_count = 0
    with engine.begin() as connection:
        _ensure_ledger(connection)
        already = _applied(connection)
        for path in files:
            if path.name in already:
                print(f"skip (already applied): {path.name}")
                continue
            sql = path.read_text(encoding="utf-8")
            # Run statements in a simple batch; Supabase's SQL editor also
            # accepts multi-statement scripts, so we execute the whole file.
            for statement in _split_statements(sql):
                connection.execute(text(statement))
            connection.execute(
                text("insert into applied_migrations (name) values (:name)"),
                {"name": path.name},
            )
            print(f"applied: {path.name}")
            applied_count += 1

    print(f"Done. {applied_count} migration(s) applied.")
    return 0


def _split_statements(sql: str) -> list[str]:
    """Split a SQL script into statements, ignoring ``$$``-quoted blocks."""
    without_comments = re.sub(r"--[^\n]*", "", sql)
    statements: list[str] = []
    buffer: list[str] = []
    in_dollar = False
    index = 0
    length = len(without_comments)
    while index < length:
        # Detect the "$$" dollar-quote delimiter (used by PL/pgSQL bodies).
        if without_comments.startswith("$$", index):
            in_dollar = not in_dollar
            buffer.append("$$")
            index += 2
            continue
        char = without_comments[index]
        if char == ";" and not in_dollar:
            statement = "".join(buffer).strip()
            if statement:
                statements.append(statement)
            buffer = []
        else:
            buffer.append(char)
        index += 1
    tail = "".join(buffer).strip()
    if tail:
        statements.append(tail)
    return statements


if __name__ == "__main__":
    raise SystemExit(main())
