"""Reusable presentational components (hero, stat cards, badges)."""

from __future__ import annotations

import html
from typing import Optional

import streamlit as st

_MODE_LABELS = {
    "live": ("Live AI Model", "live"),
    "finetuned": ("Fine-Tuned Model", "finetuned"),
    "seed": ("Seed Demo Mode", "seed"),
}


def esc(value: object) -> str:
    """HTML-escape any value for safe embedding."""
    return html.escape(str(value if value is not None else ""))


def mode_badge(model_mode: Optional[str]) -> str:
    """Return an HTML badge for a model mode."""
    label, css = _MODE_LABELS.get(
        (model_mode or "").lower(), (f"Mode: {model_mode or 'unknown'}", "neutral")
    )
    return f'<span class="hat-badge {css}">{esc(label)}</span>'


def hero(title: str, subtitle: str) -> None:
    """Render the page hero banner."""
    st.markdown(
        f"""
        <div class="hat-hero hat-fade">
          <h1>{esc(title)}</h1>
          <p>{esc(subtitle)}</p>
        </div>
        """,
        unsafe_allow_html=True,
    )


def stat_card(value: str, label: str) -> None:
    """Render a single statistic card."""
    st.markdown(
        f"""
        <div class="hat-card hat-stat">
          <div class="hat-stat-value">{esc(value)}</div>
          <div class="hat-stat-label">{esc(label)}</div>
        </div>
        """,
        unsafe_allow_html=True,
    )


def note(text: str) -> None:
    """Render a muted note box."""
    st.markdown(f'<div class="hat-note">{esc(text)}</div>', unsafe_allow_html=True)


def warn(text: str) -> None:
    """Render a warning box."""
    st.markdown(f'<div class="hat-warn">{esc(text)}</div>', unsafe_allow_html=True)


def question_bubble(text: str) -> None:
    """Render the student's question bubble."""
    st.markdown(
        f'<div class="hat-question">{esc(text)}</div>', unsafe_allow_html=True
    )
