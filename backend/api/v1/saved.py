"""Saved-doubts (revision list) endpoints."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.api.deps import get_current_user_id
from backend.database.session import get_db
from backend.schemas.saved import (
    SavedDoubtCreate,
    SavedDoubtDelete,
    SavedDoubtList,
    SavedDoubtOut,
)
from backend.services import saved_service

router = APIRouter(tags=["saved"])


@router.post("/saved", response_model=SavedDoubtOut)
def create_saved(
    request: SavedDoubtCreate,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> SavedDoubtOut:
    """Bookmark an answer for later revision."""
    return saved_service.save_doubt(db, request, user_id)


@router.get("/saved", response_model=SavedDoubtList)
def list_saved(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> SavedDoubtList:
    """List the current user's bookmarked answers."""
    return saved_service.list_saved(db, user_id, limit=limit)


@router.delete("/saved/{saved_id}", response_model=SavedDoubtDelete)
def delete_saved(
    saved_id: uuid.UUID,
    db: Session = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> SavedDoubtDelete:
    """Remove a bookmark owned by the current user."""
    return saved_service.delete_saved(db, saved_id, user_id)
