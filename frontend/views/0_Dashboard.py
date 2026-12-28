"""Home / learning dashboard."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme
from frontend.components.cards import esc, note, stat_card
from frontend.services.api_client import ApiError
from frontend.services.cached_reads import submit_dashboard_reads

init_session_state()
install_theme()
client = get_client()
metrics_future, history_future = submit_dashboard_reads(
    client.base_url, client.user_id or ""
)

subject = esc(st.session_state.get("subject", ""))
level = esc(st.session_state.get("level", ""))

try:
    metrics = metrics_future.result()
except ApiError as exc:
    metrics = {}
    metrics_error = exc.message
else:
    metrics_error = None

st.markdown(
    f"""
    <section class="hat-welcome-card hat-fade">
      <div class="hat-welcome-copy">
        <div class="hat-eyebrow">YOUR PERSONAL LEARNING STUDIO</div>
        <h1>Welcome to BolBodh</h1>
        <p>Big ideas, made easier to understand. Ask naturally, learn at your
           pace, and come back whenever you’re ready.</p>
        <div class="hat-context-chips">
          <span>{subject}</span>
          <span>{level} level</span>
        </div>
      </div>
      <div class="hat-welcome-art" aria-hidden="true">
        <div class="hat-welcome-mark">ब</div>
        <span class="hat-welcome-tag tag-ask">ASK</span>
        <span class="hat-welcome-tag tag-learn">LEARN</span>
        <span class="hat-welcome-tag tag-practice">PRACTICE</span>
      </div>
    </section>
    """,
    unsafe_allow_html=True,
)

st.markdown("#### Your learning snapshot")
if metrics_error:
    note(f"Activity metrics are unavailable right now: {metrics_error}")

with st.container(key="dashboard-metrics"):
    metrics_columns = st.columns(4)
    with metrics_columns[0]:
        stat_card(str(metrics.get("total_questions", "—")), "Doubts asked")
    with metrics_columns[1]:
        stat_card(str(metrics.get("total_conversations", "—")), "Conversations")
    with metrics_columns[2]:
        satisfaction = metrics.get("satisfaction_rate")
        stat_card(
            f"{int(satisfaction * 100)}%"
            if isinstance(satisfaction, (int, float))
            else "—",
            "Satisfaction",
        )
    with metrics_columns[3]:
        p50 = (metrics.get("latency_ms") or {}).get("p50")
        stat_card(
            f"{p50:.0f} ms" if isinstance(p50, (int, float)) else "—",
            "Median response",
        )

st.write("")
with st.container(key="dashboard-actions"):
    action_col, guide_col = st.columns([1.2, 0.8], gap="large")
    with action_col:
        with st.container(border=True):
            st.markdown('<div class="hat-card-kicker">START LEARNING</div>', unsafe_allow_html=True)
            st.markdown("### What would you like to understand?")
            st.markdown(
                "No perfect wording needed. Ask in Hinglish, English, or a mix—"
                "we’ll work through the idea one step at a time."
            )
            st.markdown(
                f'<div class="hat-focus-line"><span>Current focus</span>'
                f'<strong>{subject} · {level}</strong></div>',
                unsafe_allow_html=True,
            )
            if st.button(
                "Ask a question",
                type="primary",
                icon=":material/arrow_forward:",
                use_container_width=True,
            ):
                st.switch_page("views/1_Chat.py")

    with guide_col:
        st.markdown(
            """
            <div class="hat-learning-plan">
              <div class="hat-card-kicker">A SIMPLE WAY TO LEARN</div>
              <h3>Build understanding, one step at a time.</h3>
              <div class="hat-plan-step">
                <span>01</span><div><strong>Understand</strong><small>Get a clear explanation</small></div>
              </div>
              <div class="hat-plan-step">
                <span>02</span><div><strong>Connect</strong><small>See a practical example</small></div>
              </div>
              <div class="hat-plan-step">
                <span>03</span><div><strong>Practice</strong><small>Check what you learned</small></div>
              </div>
            </div>
            """,
            unsafe_allow_html=True,
        )

st.markdown("#### Pick up where you left off")
try:
    history = history_future.result()
    conversations = history.get("conversations", [])
    if not conversations:
        note("No conversations yet. Start with a question whenever you’re ready.")
    for conversation in conversations:
        with st.container(border=True):
            left, right = st.columns([4, 1])
            with left:
                st.markdown(
                    f"**{esc(conversation.get('title', 'Conversation'))}**  \n"
                    f"<span class='hat-muted'>{esc(conversation.get('subject'))} · "
                    f"{esc(conversation.get('student_level'))} · "
                    f"{conversation.get('message_count', 0)} messages</span>",
                    unsafe_allow_html=True,
                )
            with right:
                if st.button(
                    "Open",
                    key=f"open_{conversation.get('id')}",
                    icon=":material/arrow_outward:",
                    use_container_width=True,
                ):
                    st.session_state["resume_conversation_id"] = conversation.get("id")
                    st.switch_page("views/1_Chat.py")
except ApiError as exc:
    note(f"History unavailable: {exc.message}")
