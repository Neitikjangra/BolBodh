from __future__ import annotations

from frontend.services import cached_reads


def test_metrics_cache_is_user_scoped_and_invalidated(monkeypatch):
    calls = []

    class _FakeApiClient:
        def __init__(self, base_url, user_id):
            self.user_id = user_id

        def metrics(self):
            calls.append(self.user_id)
            return {"user_id": self.user_id}

    monkeypatch.setattr(cached_reads, "ApiClient", _FakeApiClient)
    cached_reads.metrics.clear()

    try:
        assert cached_reads.metrics("http://backend", "user-a") == {"user_id": "user-a"}
        assert cached_reads.metrics("http://backend", "user-a") == {"user_id": "user-a"}
        assert cached_reads.metrics("http://backend", "user-b") == {"user_id": "user-b"}
        assert calls == ["user-a", "user-b"]

        cached_reads.invalidate_user_reads("http://backend", "user-a")
        cached_reads.metrics("http://backend", "user-a")
        assert calls == ["user-a", "user-b", "user-a"]
    finally:
        cached_reads.metrics.clear()
