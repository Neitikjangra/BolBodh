from __future__ import annotations

from ai.providers import http_client


def test_provider_client_reuses_connection_pool(monkeypatch):
    created = []

    class _FakeClient:
        def __init__(self, timeout):
            self.timeout = timeout
            created.append(self)

        def close(self):
            pass

    monkeypatch.setattr(http_client.httpx, "Client", _FakeClient)
    http_client.get_http_client.cache_clear()

    try:
        first = http_client.get_http_client(12)
        second = http_client.get_http_client(12)

        assert first is second
        assert first.timeout == 12
        assert len(created) == 1
    finally:
        http_client.get_http_client.cache_clear()
