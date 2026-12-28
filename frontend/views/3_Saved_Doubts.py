"""Saved doubts (personal revision list) page."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme
from frontend.components.cards import esc, hero, mode_badge, note
from frontend.services.api_client import ApiError
from frontend.services.cached_reads import invalidate_user_reads
from frontend.services.cached_reads import saved as cached_saved

init_session_state()
install_theme()
client = get_client()

hero("Saved Doubts", "Revision ke liye important answers yahan bookmark karo.")

try:
    saved = cached_saved(client.base_url, client.user_id or "", limit=200)
except ApiError as exc:
    note(f"Saved doubts unavailable: {exc.message}")
    st.stop()

items = saved.get("items", [])
st.caption(f"{saved.get('total', 0)} saved answer(s)")

if not items:
    note(
        "Abhi koi saved answer nahi hai. AI Chat mein kisi answer ke neeche "
        "'🔖 Save' par click karo."
    )
    if st.button("💬 Go to AI Chat", type="primary"):
        st.switch_page("views/1_Chat.py")
    st.stop()

for item in items:
    saved_id = item.get("id")
    with st.container(border=True):
        details_column, action_column = st.columns([5, 1])
        with details_column:
            st.markdown(
                f"{mode_badge(item.get('model_mode'))} "
                f"<span class='hat-badge neutral'>{esc(item.get('subject') or '—')}</span> "
                f"<span class='hat-badge neutral'>{esc(item.get('student_level') or '—')}</span>",
                unsafe_allow_html=True,
            )
        with action_column:
            remove_saved = st.button(
                "Remove",
                key=f"rm_saved_{saved_id}",
                icon=":material/delete:",
                use_container_width=True,
            )
        if item.get("question"):
            st.markdown(f"**Q:** {esc(item.get('question'))}")
        if item.get("answer_excerpt"):
            st.markdown(
                f"<div class='hat-section-body'>{esc(item.get('answer_excerpt'))}</div>",
                unsafe_allow_html=True,
            )
        if item.get("note"):
            st.caption(f"Note: {item.get('note')}")

        if remove_saved:
            try:
                client.delete_saved(saved_id)
                invalidate_user_reads(client.base_url, client.user_id or "")
                st.toast("Removed from saved doubts.", icon="🗑️")
                st.rerun()
            except ApiError as exc:
                st.warning(exc.message)
    st.divider()
