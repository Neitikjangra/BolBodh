"""Database-backed tests for feedback and conversation-history endpoints.

All tests require a configured database and skip cleanly when ``SUPABASE_DB_URL``
is unset (see the module-level ``pytestmark``). They assert the ownership and
upsert semantics documented for the services.
"""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.usefixtures("db_required")


def _create_conversation(client, headers: dict[str, str]) -> dict:
    """Seed one conversation via the chat endpoint and return its response body."""
    response = client.post(
        "/api/v1/chat",
        headers=headers,
        json={
            "message": "Gradient descent kya hota hai?",
            "subject": "Machine Learning",
            "level": "Beginner",
            "mode": "seed",
        },
    )
    assert response.status_code == 200
    return response.json()


class TestHistory:
    def test_created_conversation_appears_in_history(self, client, auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        listing = client.get("/api/v1/history", headers=auth_headers)
        assert listing.status_code == 200
        body = listing.json()
        assert body["total"] >= 1
        assert any(item["id"] == created["conversation_id"] for item in body["conversations"])

    def test_history_detail_contains_both_roles(self, client, auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        detail = client.get(
            f"/api/v1/history/{created['conversation_id']}", headers=auth_headers
        )
        assert detail.status_code == 200
        roles = {message["role"] for message in detail.json()["messages"]}
        assert {"user", "assistant"} <= roles

    def test_history_is_scoped_to_the_owner(self, client, auth_headers, other_auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        response = client.get(
            f"/api/v1/history/{created['conversation_id']}", headers=other_auth_headers
        )
        assert response.status_code == 404

    def test_delete_removes_the_conversation(self, client, auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        deleted = client.delete(
            f"/api/v1/history/{created['conversation_id']}", headers=auth_headers
        )
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True
        missing = client.get(
            f"/api/v1/history/{created['conversation_id']}", headers=auth_headers
        )
        assert missing.status_code == 404


class TestFeedback:
    def test_feedback_upsert_marks_updates(self, client, auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        message_id = created["answer_message_id"]

        first = client.post(
            "/api/v1/feedback",
            headers=auth_headers,
            json={"message_id": message_id, "rating": 1},
        )
        assert first.status_code == 200
        assert first.json()["updated"] is False

        second = client.post(
            "/api/v1/feedback",
            headers=auth_headers,
            json={"message_id": message_id, "rating": -1, "feedback_type": "thumbs_down"},
        )
        assert second.status_code == 200
        assert second.json()["updated"] is True
        assert second.json()["rating"] == -1

    def test_feedback_for_unknown_message_is_404(self, client, auth_headers, new_uuid) -> None:
        response = client.post(
            "/api/v1/feedback",
            headers=auth_headers,
            json={"message_id": new_uuid, "rating": 1},
        )
        assert response.status_code == 404

    def test_feedback_type_is_validated(self, client, auth_headers) -> None:
        created = _create_conversation(client, auth_headers)
        response = client.post(
            "/api/v1/feedback",
            headers=auth_headers,
            json={
                "message_id": created["answer_message_id"],
                "rating": 0,
                "feedback_type": "not-a-real-type",
            },
        )
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "validation_error"
