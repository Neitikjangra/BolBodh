"""Short-lived, user-scoped caches for read-only dashboard requests."""

from __future__ import annotations

import atexit
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any, Dict

import streamlit as st

from frontend.services.api_client import ApiClient


@st.cache_resource(show_spinner=False)
def _dashboard_read_executor() -> ThreadPoolExecutor:
    executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="bolbodh-read")
    atexit.register(executor.shutdown, wait=False, cancel_futures=True)
    return executor


@st.cache_data(ttl=15, show_spinner=False)
def metrics(base_url: str, user_id: str) -> Dict[str, Any]:
    return ApiClient(base_url=base_url, user_id=user_id).metrics()


@st.cache_data(ttl=15, show_spinner=False)
def history(base_url: str, user_id: str, limit: int) -> Dict[str, Any]:
    return ApiClient(base_url=base_url, user_id=user_id).history(limit=limit)


@st.cache_data(ttl=15, show_spinner=False)
def saved(base_url: str, user_id: str, limit: int) -> Dict[str, Any]:
    return ApiClient(base_url=base_url, user_id=user_id).saved(limit=limit)


@st.cache_data(ttl=30, show_spinner=False)
def evaluation_summary(base_url: str) -> Dict[str, Any]:
    return ApiClient(base_url=base_url).evaluation_summary()


def submit_dashboard_reads(
    base_url: str, user_id: str
) -> tuple[Future[Dict[str, Any]], Future[Dict[str, Any]]]:
    """Fetch independent dashboard reads concurrently while retaining caching."""
    executor = _dashboard_read_executor()
    return (
        executor.submit(metrics, base_url, user_id),
        executor.submit(history, base_url, user_id, 6),
    )


def invalidate_user_reads(base_url: str, user_id: str) -> None:
    """Invalidate the dashboard reads affected by this user's mutations."""
    metrics.clear(base_url, user_id)
    history.clear(base_url, user_id, 6)
    history.clear(base_url, user_id, 100)
    saved.clear(base_url, user_id, 200)
