from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy.dialects import postgresql

from backend.models import Conversation, Message, SavedDoubt
from backend.services.metrics_service import compute_metrics
from backend.services.saved_service import list_saved


class _Result:
    def __init__(self, *, one=None, rows=None):
        self._one = one
        self._rows = rows or []

    def one(self):
        return self._one

    def all(self):
        return self._rows


class _MetricsSession:
    def __init__(self):
        self.statements = []

    def execute(self, statement):
        self.statements.append(statement)
        if len(self.statements) == 1:
            return _Result(one=(4, 8, 7, 3, 2, 1, 0.125))
        if len(self.statements) == 2:
            return _Result(one=(45, 230, 91.25, 4))
        return _Result(rows=[("live", 6), ("seed", 1)])


def test_metrics_aggregate_in_database_without_loading_latency_rows():
    db = _MetricsSession()

    metrics = compute_metrics(db)

    assert len(db.statements) == 3
    latency_sql = str(db.statements[1].compile(dialect=postgresql.dialect()))
    assert "percentile_cont" in latency_sql
    assert metrics.total_conversations == 4
    assert metrics.total_questions == 8
    assert metrics.total_answers == 7
    assert metrics.feedback_count == 3
    assert metrics.satisfaction_rate == 0.667
    assert metrics.latency_ms.p50 == 45
    assert metrics.latency_ms.p95 == 230
    assert metrics.latency_ms.samples == 4
    assert metrics.total_estimated_cost == 0.125
    assert metrics.model_mode_counts == {"live": 6, "seed": 1}


def test_saved_list_uses_one_joined_query_and_preserves_question_context():
    now = datetime.now(UTC)
    user_id = uuid4()
    conversation_id = uuid4()
    message_id = uuid4()
    saved = SavedDoubt(
        id=uuid4(),
        user_id=user_id,
        message_id=message_id,
        note="Review",
        created_at=now,
    )
    message = Message(
        id=message_id,
        conversation_id=conversation_id,
        role="assistant",
        content="A concise answer",
        model_mode="live",
        created_at=now,
    )
    conversation = Conversation(
        id=conversation_id,
        user_id=user_id,
        title="Gradient descent",
        subject="Machine Learning",
        student_level="Beginner",
        created_at=now,
        updated_at=now,
    )

    class _SavedSession:
        def __init__(self):
            self.statements = []

        def execute(self, statement):
            self.statements.append(statement)
            return _Result(rows=[(saved, message, conversation, "What is gradient descent?")])

    db = _SavedSession()
    result = list_saved(db, user_id)

    assert len(db.statements) == 1
    assert result.total == 1
    assert result.items[0].question == "What is gradient descent?"
    assert result.items[0].answer_excerpt == "A concise answer"
    assert result.items[0].subject == "Machine Learning"
    assert result.items[0].note == "Review"
