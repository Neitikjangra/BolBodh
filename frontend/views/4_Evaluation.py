"""Evaluation dashboard: live metrics + held-out evaluation summary."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme
from frontend.components.cards import hero, note, stat_card, warn
from frontend.services.api_client import ApiError
from frontend.services.cached_reads import evaluation_summary as cached_evaluation_summary
from frontend.services.cached_reads import metrics as cached_metrics

init_session_state()
install_theme()
client = get_client()

hero(
    "Evaluation",
    "Live usage metrics aur held-out test set par model evaluation — sab ek jagah.",
)

# --- Live metrics ----------------------------------------------------------
with st.container(border=True, key="evaluation-metrics"):
    st.markdown("#### Live usage metrics")
    try:
        metrics = cached_metrics(client.base_url, client.user_id or "")
        c1, c2, c3, c4 = st.columns(4)
        with c1:
            stat_card(str(metrics.get("total_questions", 0)), "Doubts asked")
        with c2:
            stat_card(str(metrics.get("total_answers", 0)), "Answers generated")
        with c3:
            satisfaction = metrics.get("satisfaction_rate")
            stat_card(
                f"{int(satisfaction * 100)}%" if isinstance(satisfaction, (int, float)) else "—",
                "Satisfaction",
            )
        with c4:
            p95 = (metrics.get("latency_ms") or {}).get("p95")
            stat_card(f"{p95:.0f} ms" if isinstance(p95, (int, float)) else "—", "p95 latency")

        st.caption(
            f"Thumbs up: {metrics.get('thumbs_up', 0)} · "
            f"Thumbs down: {metrics.get('thumbs_down', 0)} · "
            f"Estimated cost: ${metrics.get('total_estimated_cost', 0):.6f} · "
            f"Latency samples: {(metrics.get('latency_ms') or {}).get('samples', 0)}"
        )
        mode_counts = metrics.get("model_mode_counts") or {}
        if mode_counts:
            st.caption(
                "Answers by mode: "
                + " · ".join(f"{k}={v}" for k, v in sorted(mode_counts.items()))
            )
    except ApiError as exc:
        note(f"Live metrics unavailable: {exc.message}")

st.divider()

# --- Held-out evaluation summary ------------------------------------------
try:
    summary = cached_evaluation_summary(client.base_url)
except ApiError as exc:
    note(f"Evaluation summary unavailable: {exc.message}")
    st.stop()

for message in summary.get("notes") or []:
    note(message)

with st.container(border=True):
    st.markdown("#### Held-out test set evaluation")
    st.caption(
        f"Dataset: {summary.get('dataset_version') or '—'} · "
        f"Evaluated answers: {summary.get('evaluated_answers', 0)} · "
        f"Last run: {summary.get('last_evaluation_date') or 'not yet run'}"
    )

    metrics_rows = summary.get("metrics") or []
    if metrics_rows:
        st.markdown("##### Core metrics")
        st.dataframe(
            [
                {
                    "Metric": row.get("name"),
                    "Value": row.get("value"),
                    "Target": row.get("target"),
                    "n": row.get("n"),
                    "Status": row.get("status"),
                }
                for row in metrics_rows
            ],
            use_container_width=True,
            hide_index=True,
        )
    else:
        warn(
            "No evaluation metrics found yet. Run the evaluation pipeline to populate "
            "these numbers — nothing is fabricated."
        )

    by_subject = summary.get("by_subject") or []
    if by_subject:
        st.markdown("##### Performance by subject")
        st.dataframe(
            [
                {
                    "Subject": row.get("label"),
                    "Correctness": row.get("correctness"),
                    "Naturalness": row.get("naturalness"),
                    "n": row.get("n"),
                }
                for row in by_subject
            ],
            use_container_width=True,
            hide_index=True,
        )

    by_level = summary.get("by_level") or []
    if by_level:
        st.markdown("##### Performance by student level")
        st.dataframe(
            [
                {
                    "Level": row.get("label"),
                    "Correctness": row.get("correctness"),
                    "Naturalness": row.get("naturalness"),
                    "n": row.get("n"),
                }
                for row in by_level
            ],
            use_container_width=True,
            hide_index=True,
        )

    ablation = summary.get("ablation") or []
    if ablation:
        st.markdown("##### Ablation study")
        st.caption(
            "Config A: base LLM, minimal prompt · Config B: full engineered prompt · "
            "Config C: prompt + few-shot · Config D: fine-tuned (when available)."
        )
        st.dataframe(
            [
                {
                    "Config": row.get("configuration"),
                    "Correctness": row.get("correctness"),
                    "Naturalness": row.get("naturalness"),
                    "Format adherence": row.get("format_adherence"),
                    "Latency (ms)": row.get("latency_ms"),
                    "Cost": row.get("cost"),
                    "Status": row.get("status"),
                }
                for row in ablation
            ],
            use_container_width=True,
            hide_index=True,
        )
