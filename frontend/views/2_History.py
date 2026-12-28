"""Conversation history page."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme
from frontend.components.cards import esc, hero, note
from frontend.services.api_client import ApiError
from frontend.services.cached_reads import history as cached_history
from frontend.services.cached_reads import invalidate_user_reads

init_session_state()
install_theme()
client = get_client()

hero("History", "Apni saari conversations dekho, kholo ya delete karo.")

try:
    history = cached_history(client.base_url, client.user_id or "", limit=100)
except ApiError as exc:
    note(f"History unavailable: {exc.message}")
    st.stop()

conversations = history.get("conversations", [])
st.caption(f"{history.get('total', 0)} conversation(s)")

if not conversations:
    note("Abhi tak koi conversation nahi hai. AI Chat page par jaake doubt poocho.")
    if st.button("💬 Go to AI Chat", type="primary"):
        st.switch_page("views/1_Chat.py")
    st.stop()

for conversation in conversations:
    conversation_id = conversation.get("id")
    confirm_key = f"confirm_del_{conversation_id}"
    with st.container(border=True):
        left, mid, right = st.columns([5, 1, 1])
        with left:
            st.markdown(
                f"**{esc(conversation.get('title', 'Conversation'))}**  \n"
                f"<span class='hat-muted'>{esc(conversation.get('subject'))} · "
                f"{esc(conversation.get('student_level'))} · "
                f"{conversation.get('message_count', 0)} messages · "
                f"{esc(str(conversation.get('updated_at', ''))[:19])}</span>",
                unsafe_allow_html=True,
            )
        with mid:
            if st.button("Open", key=f"open_{conversation_id}", use_container_width=True):
                st.session_state["resume_conversation_id"] = conversation_id
                st.switch_page("views/1_Chat.py")
        with right:
            if not st.session_state.get(confirm_key):
                if st.button(
                    "Delete",
                    key=f"del_{conversation_id}",
                    icon=":material/delete:",
                    use_container_width=True,
                ):
                    st.session_state[confirm_key] = True
                    st.rerun()
        if st.session_state.get(confirm_key):
            st.warning("Delete this conversation and its saved answers?")
            confirm_col, cancel_col = st.columns([1, 1])
            if confirm_col.button(
                "Confirm delete",
                key=f"do_del_{conversation_id}",
                type="primary",
                use_container_width=True,
            ):
                try:
                    client.delete_conversation(conversation_id)
                    invalidate_user_reads(client.base_url, client.user_id or "")
                    st.session_state.pop(confirm_key, None)
                    st.toast("Conversation deleted.", icon="🗑️")
                    st.rerun()
                except ApiError as exc:
                    st.warning(exc.message)
            if cancel_col.button(
                "Keep conversation",
                key=f"cancel_del_{conversation_id}",
                use_container_width=True,
            ):
                st.session_state.pop(confirm_key, None)
                st.rerun()
    st.divider()
