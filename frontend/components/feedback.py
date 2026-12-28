"""Feedback controls for an answer: thumbs, explain-more, one-more-example."""

from __future__ import annotations

from typing import Any, Dict

import streamlit as st

from frontend.services.api_client import ApiClient, ApiError
from frontend.services.cached_reads import invalidate_user_reads


def _regenerate(payload: Dict[str, Any], client: ApiClient, action: str) -> None:
    """Request a regenerated answer and append it to the thread."""
    try:
        with st.spinner("Naya answer bana rahe hain..."):
            result = client.followup(
                message_id=payload.get("answer_message_id"),
                action=action,
                subject=payload.get("subject", "Other"),
                level=payload.get("level", "Beginner"),
            )
            invalidate_user_reads(client.base_url, client.user_id or "")
        st.session_state.thread.append({"type": "answer", "payload": result})
    except ApiError as exc:
        st.session_state["last_error"] = exc.message
    st.rerun()


def feedback_row(payload: Dict[str, Any], client: ApiClient, key_prefix: str) -> None:
    """Render the feedback controls for a single answer."""
    message_id = payload.get("answer_message_id")
    if not message_id:
        return

    columns = st.columns([1, 1, 1.4, 1.4, 1])
    with columns[0]:
        up = st.button("👍 Helpful", key=f"{key_prefix}_up", use_container_width=True)
    with columns[1]:
        down = st.button("👎 Not helpful", key=f"{key_prefix}_down", use_container_width=True)
    with columns[2]:
        simpler = st.button("Explain more simply", key=f"{key_prefix}_simpler", use_container_width=True)
    with columns[3]:
        example = st.button("Give one more example", key=f"{key_prefix}_example", use_container_width=True)
    with columns[4]:
        save = st.button("🔖 Save", key=f"{key_prefix}_save", use_container_width=True)

    if up or down:
        try:
            client.feedback(
                message_id=message_id,
                rating=1 if up else -1,
                feedback_type="thumbs_up" if up else "thumbs_down",
            )
            invalidate_user_reads(client.base_url, client.user_id or "")
            st.toast("Feedback saved. Thanks!", icon="✅")
        except ApiError as exc:
            st.warning(exc.message)

    if save:
        try:
            client.save_doubt(message_id=message_id)
            invalidate_user_reads(client.base_url, client.user_id or "")
            st.toast("Answer saved to your revision list.", icon="🔖")
        except ApiError as exc:
            st.warning(exc.message)

    if simpler:
        _regenerate(payload, client, "explain_more")
    if example:
        _regenerate(payload, client, "more_example")
