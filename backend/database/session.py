"""Database engine and session management (Supabase PostgreSQL)."""

from __future__ import annotations

from typing import Iterator, Optional

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, URL, make_url
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import QueuePool

from backend.core.config import settings
from backend.core.exceptions import DatabaseError
from backend.core.logging import get_logger

logger = get_logger(__name__)

_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker] = None


def _normalise_db_url(url: str) -> URL:
    """Normalise PostgreSQL URLs and require TLS for Supabase connections."""
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    if url.startswith("postgresql+asyncpg://"):
        url = url.replace("postgresql+asyncpg://", "postgresql://", 1)

    parsed = make_url(url)
    host = (parsed.host or "").lower()
    sslmode = parsed.query.get("sslmode")
    if host.endswith(("supabase.co", "supabase.com")) and sslmode in {
        None,
        "disable",
        "allow",
        "prefer",
    }:
        query = dict(parsed.query)
        query["sslmode"] = "require"
        parsed = parsed.set(query=query)
    return parsed


def get_engine() -> Engine:
    """Return a lazily-created, cached SQLAlchemy engine.

    Raises:
        DatabaseError: when ``SUPABASE_DB_URL`` is not configured.
    """
    global _engine
    if _engine is not None:
        return _engine

    if not settings.database_configured:
        raise DatabaseError(
            "Database is not configured. Set SUPABASE_DB_URL to enable persistence."
        )

    url = _normalise_db_url(settings.supabase_db_url)
    try:
        _engine = create_engine(
            url,
            poolclass=QueuePool,
            pool_size=settings.db_pool_size,
            max_overflow=settings.db_max_overflow,
            pool_recycle=settings.db_pool_recycle,
            pool_pre_ping=True,
            future=True,
        )
    except Exception as exc:  # pragma: no cover - engine construction guard
        raise DatabaseError(
            "Could not create the database engine. Check SUPABASE_DB_URL "
            "and the PostgreSQL driver configuration."
        ) from exc
    return _engine


def get_session_factory() -> sessionmaker:
    """Return the cached session factory."""
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(
            bind=get_engine(), autoflush=False, autocommit=False, future=True
        )
    return _SessionLocal


def get_db() -> Iterator[Session]:
    """FastAPI dependency yielding a scoped database session."""
    session = get_session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def check_database() -> dict:
    """Probe database connectivity. Returns a redacted status dict."""
    if not settings.database_configured:
        return {"configured": False, "connected": False, "detail": "SUPABASE_DB_URL not set"}
    try:
        engine = get_engine()
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"configured": True, "connected": True, "detail": "ok"}
    except Exception as exc:
        error_type = type(exc).__name__
        logger.warning(
            "Database connectivity check failed",
            extra={"extra_fields": {"error_type": error_type}},
        )
        return {"configured": True, "connected": False, "detail": error_type}


def dispose_engine() -> None:
    """Dispose of the engine (used in tests / shutdown)."""
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _SessionLocal = None
