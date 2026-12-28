from __future__ import annotations

from backend.database.session import _normalise_db_url


def test_supabase_urls_require_encrypted_database_connections():
    url = _normalise_db_url(
        "postgres://student:secret@db.example.supabase.co:5432/bolbodh"
    )

    assert url.drivername == "postgresql"
    assert url.query["sslmode"] == "require"


def test_unsafe_supabase_ssl_modes_are_upgraded():
    url = _normalise_db_url(
        "postgresql://student:secret@aws.pooler.supabase.com:6543/bolbodh"
        "?sslmode=prefer"
    )

    assert url.query["sslmode"] == "require"


def test_explicit_verified_tls_mode_is_preserved():
    url = _normalise_db_url(
        "postgresql://student:secret@db.example.supabase.co:5432/bolbodh"
        "?sslmode=verify-full"
    )

    assert url.query["sslmode"] == "verify-full"


def test_non_supabase_database_url_keeps_its_tls_setting():
    url = _normalise_db_url("postgresql://localhost:5432/bolbodh")

    assert "sslmode" not in url.query
