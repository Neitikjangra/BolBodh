"""Hinglish AI Learning Assistant — Streamlit entrypoint.

Run locally:
    streamlit run frontend/app.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

# Make the repository root importable before importing project packages.
_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from frontend.branding import load_brand_image  # noqa: E402

st.set_page_config(
    page_title="BolBodh — Samjho apni bhasha mein",
    page_icon=load_brand_image(),
    layout="wide",
    initial_sidebar_state="auto",
)

from frontend.bootstrap import get_client, init_session_state  # noqa: E402
from frontend.components.sidebar import render_mobile_navigation, render_sidebar  # noqa: E402

init_session_state()

pages = {
    "Learn": [
        st.Page("views/0_Dashboard.py", title="Dashboard", icon=":material/home:", default=True),
        st.Page("views/1_Chat.py", title="AI Chat", icon=":material/forum:"),
        st.Page("views/2_History.py", title="History", icon=":material/history:"),
        st.Page("views/3_Saved_Doubts.py", title="Saved Doubts", icon=":material/bookmark:"),
    ],
    "Insights": [
        st.Page("views/4_Evaluation.py", title="Evaluation", icon=":material/insights:"),
    ],
    "General": [
        st.Page("views/5_Settings.py", title="Settings", icon=":material/settings:"),
    ],
}

navigation = st.navigation(pages, position="hidden")
render_sidebar(get_client(), pages)
render_mobile_navigation(pages, navigation)
navigation.run()
