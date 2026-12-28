"""Aggregate API v1 router."""

from __future__ import annotations

from fastapi import APIRouter

from backend.api.v1 import chat, feedback, history, saved, system

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(chat.router)
api_router.include_router(feedback.router)
api_router.include_router(history.router)
api_router.include_router(saved.router)
api_router.include_router(system.router)
