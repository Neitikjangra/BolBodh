"""SQLAlchemy declarative base and shared column conventions."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.types import CHAR, TypeDecorator


class GUID(TypeDecorator):
    """Platform-independent UUID stored as ``CHAR(36)``.

    Postgres has a native UUID type; we use CHAR(36) via this decorator so the
    same model definitions also work against SQLite in isolated unit tests.
    """

    impl = CHAR
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return uuid.UUID(value) if not isinstance(value, uuid.UUID) else value


def utcnow() -> datetime:
    """Timezone-aware UTC now (application-side default)."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


# Reusable column type for created_at style fields.
CreatedAt = DateTime(timezone=True)
