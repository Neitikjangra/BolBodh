"""Shared sidebar: identity, selectors and connection status."""

from __future__ import annotations

from typing import Any, Dict

import streamlit as st

from frontend.bootstrap import levels, subjects
from frontend.branding import brand_image_data_uri
from frontend.services.api_client import ApiClient, ApiError


@st.cache_data(ttl=20, show_spinner=False)
def _health(base_url: str, user_id: str) -> Dict[str, Any]:
    client = ApiClient(base_url=base_url, user_id=user_id)
    return client.health()


def _status_dot(ok: bool, ok_text: str, bad_text: str) -> str:
    if ok:
        return f'<div class="hat-status"><span class="hat-status-dot is-ok"></span>{ok_text}</div>'
    return f'<div class="hat-status"><span class="hat-status-dot is-warn"></span>{bad_text}</div>'


def render_mobile_navigation(pages: Dict[str, Any], current_page: Any) -> None:
    """Render a compact, always-visible page menu for narrow screens."""
    links = [
        (pages["Learn"][0], "Home", ":material/home:"),
        (pages["Learn"][1], "Chat", ":material/forum:"),
        (pages["Learn"][2], "History", ":material/history:"),
        (pages["Learn"][3], "Saved", ":material/bookmark:"),
        (pages["Insights"][0], "Eval", ":material/insights:"),
        (pages["General"][0], "Settings", ":material/settings:"),
    ]

    with st.container(key="mobile-navigation"):
        st.markdown(
            f'<div class="hat-mobile-brand"><img src="{brand_image_data_uri()}" '
            'alt=""><strong>BolBodh</strong></div>',
            unsafe_allow_html=True,
        )
        for start in range(0, len(links), 3):
            columns = st.columns(3)
            row_links = links[start : start + 3]
            for index in range(len(row_links)):
                page, label, icon = row_links[index]
                with columns[index]:
                    active = page.url_path == current_page.url_path
                    item_key = (
                        "mobile-nav-item-active"
                        if active
                        else f"mobile-nav-item-{start + index}"
                    )
                    with st.container(key=item_key):
                        st.page_link(
                            page,
                            label=label,
                            icon=icon,
                            use_container_width=True,
                        )


def render_sidebar(client: ApiClient, pages: Dict[str, Any]) -> None:
    """Render the sidebar. Returns nothing; mutates session state."""
    nav_groups = [
        (
            "Learn",
            [
                (pages["Learn"][0], "Dashboard", ":material/home:"),
                (pages["Learn"][1], "AI Chat", ":material/forum:"),
                (pages["Learn"][2], "History", ":material/history:"),
                (pages["Learn"][3], "Saved Doubts", ":material/bookmark:"),
            ],
        ),
        (
            "Insights",
            [(pages["Insights"][0], "Evaluation", ":material/insights:")],
        ),
        (
            "General",
            [(pages["General"][0], "Settings", ":material/settings:")],
        ),
    ]

    with st.sidebar:
        st.markdown(
            f'<div class="hat-logo-frame"><img src="{brand_image_data_uri()}" '
            'alt="BolBodh — Samjho apni bhasha mein"></div>',
            unsafe_allow_html=True,
        )
        st.caption("Samjho apni bhasha mein.")

        for group, links in nav_groups:
            st.markdown(f'<div class="hat-nav-label">{group}</div>', unsafe_allow_html=True)
            for page, label, icon in links:
                st.page_link(
                    page,
                    label=label,
                    icon=icon,
                    use_container_width=True,
                )

        st.divider()

        # --- Learning context -----------------------------------------
        st.markdown("#### Your learning context")
        st.selectbox("Subject", options=subjects(), key="subject")
        st.selectbox("Student level", options=levels(), key="level")

        if st.button("New conversation", icon=":material/add:", use_container_width=True):
            st.session_state["conversation_id"] = None
            st.session_state["thread"] = []
            st.rerun()

        st.divider()

        # --- Connection status ----------------------------------------
        st.markdown("#### System status")
        try:
            health = _health(client.base_url, client.user_id or "")
            db = health.get("database", {})
            llm = health.get("llm_provider", {})
            st.markdown(
                _status_dot(bool(db.get("configured")), "Database configured", "Database not configured"),
                unsafe_allow_html=True,
            )
            st.markdown(
                _status_dot(bool(llm.get("configured")), "Live model ready", "Live model not configured"),
                unsafe_allow_html=True,
            )
            st.caption(
                f"v{health.get('version', '?')} · {health.get('environment', '?')} · "
                f"{llm.get('provider', '?')}"
            )
            missing = health.get("missing_credentials") or []
            if missing:
                st.caption("Missing: " + ", ".join(missing))
        except ApiError as exc:
            st.markdown(
                '<div class="hat-status"><span class="hat-status-dot is-warn"></span>'
                "Backend unreachable</div>",
                unsafe_allow_html=True,
            )
            st.caption(exc.message)

        st.divider()
        st.caption(
            "Educational assistant — not a replacement for textbooks, teachers "
            "or official university material."
        )
