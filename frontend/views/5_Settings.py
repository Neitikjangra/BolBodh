"""Settings / system status page."""

from __future__ import annotations

import streamlit as st

from frontend.bootstrap import get_client, init_session_state, install_theme, levels, subjects
from frontend.components.cards import esc, hero, note, warn
from frontend.services.api_client import ApiError

init_session_state()
install_theme()
client = get_client()

hero("Settings", "Session, connection aur system status — sab transparent.")


def _sync_subject() -> None:
    st.session_state["subject"] = st.session_state["settings_subject"]


def _sync_level() -> None:
    st.session_state["level"] = st.session_state["settings_level"]


# --- Session ---------------------------------------------------------------
with st.container(border=True, key="settings-session"):
    st.markdown("#### Session privacy")
    st.markdown(
        "Anonymous session active. The session identifier separates records but is "
        "not an authentication credential."
    )
    note(
        "Anonymous mode is not account authentication. Avoid entering passwords, "
        "payment details, or other sensitive personal information."
    )

    col_a, col_b = st.columns(2)
    st.session_state["settings_subject"] = st.session_state["subject"]
    st.session_state["settings_level"] = st.session_state["level"]
    with col_a:
        st.selectbox(
            "Default subject",
            options=subjects(),
            key="settings_subject",
            on_change=_sync_subject,
        )
    with col_b:
        st.selectbox(
            "Default student level",
            options=levels(),
            key="settings_level",
            on_change=_sync_level,
        )

    if st.button(
        "Start a fresh session (new anonymous id)",
        icon=":material/refresh:",
    ):
        from frontend.services.api_client import new_user_id

        st.session_state["user_id"] = new_user_id()
        st.session_state["conversation_id"] = None
        st.session_state["thread"] = []
        st.toast("New anonymous session started.", icon="🔄")
        st.rerun()

st.divider()

# --- Backend / dependency status ------------------------------------------
try:
    health = client.health()
except ApiError as exc:
    warn(f"Backend unreachable: {exc.message}")
    st.stop()

db = health.get("database", {})
llm = health.get("llm_provider", {})

with st.container(border=True):
    st.markdown("#### Connection & dependencies")
    st.markdown(
        f"**Backend URL:** `{esc(client.base_url)}`  \n"
        f"**Status:** {esc(health.get('status'))} · "
        f"**Version:** {esc(health.get('version'))} · "
        f"**Environment:** {esc(health.get('environment'))}"
    )
    db_column, model_column = st.columns(2)
    with db_column:
        st.markdown("##### Database")
        db_connected = bool(db.get("connected"))
        st.markdown(
            f'<div class="hat-status-panel">'
            f'<span class="hat-status-dot {"is-ok" if db_connected else "is-warn"}"></span>'
            f'<div><strong>{"Connected" if db_connected else "Not connected"}</strong>'
            f'<small>Supabase PostgreSQL</small></div></div>',
            unsafe_allow_html=True,
        )
        st.caption(f"Configured: {'Yes' if db.get('configured') else 'No'}")
        if db.get("detail") and db.get("detail") != "ok":
            st.caption(f"Detail: {esc(db.get('detail'))}")

    with model_column:
        st.markdown("##### Live AI model")
        model_ready = bool(llm.get("configured"))
        st.markdown(
            f'<div class="hat-status-panel">'
            f'<span class="hat-status-dot {"is-ok" if model_ready else "is-warn"}"></span>'
            f'<div><strong>{"Ready" if model_ready else "Not configured"}</strong>'
            f'<small>{esc(llm.get("provider"))} · {esc(llm.get("model"))}</small></div></div>',
            unsafe_allow_html=True,
        )
        st.caption(
            "Fine-tuned model: "
            f"{'Available' if health.get('finetuned_available') else 'Not available'}"
        )

missing = health.get("missing_credentials") or []
if missing:
    warn(
        "Missing credentials / configuration: "
        + ", ".join(str(item) for item in missing)
        + ". Live answers ke liye inhe .env mein set karo (see .env.example)."
    )
else:
    note("All required credentials appear to be configured.")

if health.get("seed_mode_allowed"):
    note(
        "Seed Demo Mode is allowed. Seed answers are always labelled and never "
        "presented as live model output."
    )

st.divider()

# --- API docs --------------------------------------------------------------
with st.container(border=True):
    st.markdown("#### API")
    st.markdown(
        f"- Interactive API docs: [{client.base_url}/docs]({client.base_url}/docs)\n"
        f"- Health endpoint: [{client.base_url}/api/v1/health]({client.base_url}/api/v1/health)\n"
        "Requests use an anonymous session identifier for data scoping; this does not "
        "replace account sign-in."
    )
