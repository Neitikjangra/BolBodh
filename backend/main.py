"""FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.api.v1.router import api_router
from backend.core.config import settings
from backend.core.exceptions import AppError
from backend.core.logging import configure_logging, get_logger
from backend.database.session import check_database
from ai.model_router import live_provider_status

configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Log configuration status on boot (never logs secret values)."""
    db = check_database()
    llm = live_provider_status()
    logger.info(
        "Application starting",
        extra={
            "extra_fields": {
                "version": settings.app_version,
                "environment": settings.environment,
                "db_configured": db.get("configured"),
                "db_connected": db.get("connected"),
                "llm_provider": llm.get("provider"),
                "llm_configured": llm.get("configured"),
                "seed_mode_allowed": settings.allow_seed_mode,
                "missing_credentials": settings.missing_credentials(),
            }
        },
    )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Subject-aware, level-aware, language-adaptive Hinglish AI tutor for "
        "Indian college students."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-User-Id"],
)


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    """Translate domain errors into structured JSON responses."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    """Never leak internal details to clients."""
    logger.error(
        "Unhandled error",
        extra={"extra_fields": {"error_type": type(exc).__name__}},
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "An unexpected error occurred. Please retry.",
            }
        },
    )


app.include_router(api_router)


@app.get("/", tags=["system"])
def root() -> dict:
    """Small banner so the deployed backend is never a blank page."""
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/api/v1/health",
    }
