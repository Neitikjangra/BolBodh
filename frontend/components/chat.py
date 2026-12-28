"""Chat rendering components: four-section answer cards and message threads."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import streamlit as st

from frontend.components.cards import esc, mode_badge, question_bubble

_SECTION_ORDER = [
    ("explanation", "Simple Hinglish Explanation"),
    ("example", "One Practical Example"),
    ("common_mistake", "One Common Mistake"),
    ("practice_question", "One Practice Question"),
]


def render_answer_card(payload: Dict[str, Any], show_feedback_id: Optional[str] = None) -> None:
    """Render a full answer card from a ChatResponse-shaped dict."""
    sections = payload.get("answer_sections") or {}
    model_mode = payload.get("model_mode", "live")
    meta_bits = [
        mode_badge(model_mode),
        f'<span class="hat-badge neutral">{esc(payload.get("subject", ""))}</span>',
        f'<span class="hat-badge neutral">{esc(payload.get("level", ""))}</span>',
    ]
    latency = payload.get("latency_ms")
    if latency is not None:
        meta_bits.append(
            f'<span class="hat-badge neutral">{esc(latency)} ms</span>'
        )

    body_parts: List[str] = []
    has_sections = any(sections.get(key) for key, _ in _SECTION_ORDER)
    if has_sections:
        for key, title in _SECTION_ORDER:
            content = sections.get(key)
            if content:
                body_parts.append(
                    f'<div class="hat-section">'
                    f'<div class="hat-section-title">{esc(title)}</div>'
                    f'<div class="hat-section-body">{esc(content).replace(chr(10), "<br>")}</div>'
                    f"</div>"
                )
    else:
        # Format could not be parsed: show the raw answer rather than nothing.
        raw = payload.get("answer_text", "")
        body_parts.append(
            f'<div class="hat-section"><div class="hat-section-body">'
            f'{esc(raw).replace(chr(10), "<br>")}</div></div>'
        )

    st.markdown(
        f"""
        <div class="hat-answer hat-fade">
          <div style="margin-bottom:.7rem;">{' '.join(meta_bits)}</div>
          {''.join(body_parts)}
        </div>
        """,
        unsafe_allow_html=True,
    )

    if model_mode == "seed":
        st.markdown(
            '<div class="hat-warn" style="margin-top:.5rem;">'
            "Ye SEED DEMO MODE ka offline answer hai — koi live AI model generate "
            "nahi hua. Live answers ke liye backend par GEMINI_API_KEY configure karo."
            "</div>",
            unsafe_allow_html=True,
        )

    warnings = payload.get("warnings") or []
    if warnings:
        with st.expander("Answer quality notes", expanded=False):
            for item in warnings:
                st.caption(f"• {item}")


def render_message(role: str, content: str, meta: Optional[Dict[str, Any]] = None) -> None:
    """Render one stored message (from history) in the chat thread."""
    meta = meta or {}
    if role == "user":
        question_bubble(content)
        return

    model_mode = meta.get("model_mode", "live")
    st.markdown(mode_badge(model_mode), unsafe_allow_html=True)
    st.markdown(content)


def render_thread(messages: List[Dict[str, Any]]) -> None:
    """Render a list of thread messages (used when reopening history)."""
    for message in messages:
        render_message(
            message.get("role", "assistant"),
            message.get("content", ""),
            {"model_mode": message.get("model_mode", "live")},
        )
        st.write("")
