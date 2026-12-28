"""User provisioning for the anonymous MVP."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from backend.models import User


def get_or_create_user(db: Session, user_id: uuid.UUID) -> User:
    """Fetch the user row, creating an anonymous user if it does not exist."""
    user = db.get(User, user_id)
    if user is None:
        user = User(id=user_id)
        db.add(user)
        db.flush()
    return user
