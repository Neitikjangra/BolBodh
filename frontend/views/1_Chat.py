"""AI Chat page — the primary learning interface."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme
from frontend.components.cards import esc, hero, note, question_bubble
from frontend.components.chat import render_answer_card
from frontend.components.feedback import feedback_row
from frontend.services.api_client import ApiError
from frontend.services.cached_reads import invalidate_user_reads

init_session_state()
install_theme()
client = get_client()


def _load_conversation(conversation_id: str) -> None:
    """Load an existing conversation into the chat thread."""
    detail = client.conversation(conversation_id)
    thread = []
    for message in detail.get("messages", []):
        if message.get("role") == "user":
            thread.append({"type": "question", "content": message.get("content", "")})
        else:
            # History stores only the raw assistant text; wrap it so the
            # existing renderer can display it.
            thread.append(
                {
                    "type": "answer",
                    "payload": {
                        "answer_text": message.get("content", ""),
                        "answer_sections": {},
                        "model_mode": message.get("model_mode", "live"),
                        "subject": detail.get("subject", ""),
                        "level": detail.get("student_level", ""),
                        "answer_message_id": message.get("id"),
                    },
                }
            )
    st.session_state["thread"] = thread
    st.session_state["conversation_id"] = conversation_id
    st.session_state["subject"] = detail.get("subject", st.session_state["subject"])
    st.session_state["level"] = detail.get("student_level", st.session_state["level"])


# --- Resume a conversation chosen from the dashboard/history ---------------
resume_id = st.session_state.pop("resume_conversation_id", None)
if resume_id:
    try:
        _load_conversation(resume_id)
    except ApiError as exc:
        st.session_state["last_error"] = exc.message

hero("AI Chat", "Poocho apne style mein — Hinglish, English, ya mix.")

# --- Answer-mode control ---------------------------------------------------
mode_labels = {
    "Auto (live if available)": "auto",
    "Live AI model only": "live",
    "Seed demo mode (offline)": "seed",
}
with st.container(border=True, key="chat-controls"):
    control_left, control_right = st.columns([1.2, 0.8])
    with control_left:
        chosen_label = st.selectbox(
            "Answer mode", options=list(mode_labels.keys()), index=0
        )
        requested_mode = mode_labels[chosen_label]
    with control_right:
        st.caption(
            f"Subject: **{esc(st.session_state['subject'])}** · "
            f"Level: **{esc(st.session_state['level'])}**  \n"
            "Change these from the sidebar."
        )

if requested_mode == "seed":
    note(
        "Seed Demo Mode is an offline fallback. Answers are template-based and "
        "always labelled 'Seed Demo Mode' — never presented as live AI output."
    )

st.divider()

# --- Render the thread -----------------------------------------------------
thread = st.session_state.get("thread", [])
if not thread:
    note("Koi bhi doubt poocho — jaise: \"Bhai, gradient descent mein learning rate zyada ho toh kya hota hai?\"")

for index, entry in enumerate(thread):
    if entry.get("type") == "question":
        question_bubble(entry.get("content", ""))
    elif entry.get("type") == "answer":
        payload = entry.get("payload", {})
        render_answer_card(payload)
        if payload.get("answer_message_id"):
            feedback_row(payload, client, key_prefix=f"fb_{index}")

# --- Error banner ----------------------------------------------------------
error = st.session_state.pop("last_error", None)
if error:
    st.error(error)

# --- Input -----------------------------------------------------------------
prompt = st.chat_input("Apna doubt likho... (Enter to send)")
if prompt:
    st.session_state["thread"].append({"type": "question", "content": prompt})
    try:
        with st.spinner("Soch raha hoon..."):
            response = client.chat(
                message=prompt,
                subject=st.session_state["subject"],
                level=st.session_state["level"],
                conversation_id=st.session_state.get("conversation_id"),
                mode=requested_mode,
            )
        st.session_state["conversation_id"] = response.get("conversation_id")
        st.session_state["thread"].append({"type": "answer", "payload": response})
        invalidate_user_reads(client.base_url, client.user_id or "")
    except ApiError as exc:
        st.session_state["last_error"] = exc.message
    st.rerun()
