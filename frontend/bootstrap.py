"""Frontend bootstrap: path setup, shared constants and session state.

Import this module at the top of every page. It guarantees the repository root
is importable (so the UI shares the backend's enums), injects the active page's
custom theme, and initialises the per-session anonymous identity.
"""

from __future__ import annotations

import importlib
import sys
from pathlib import Path
from typing import List

# ---------------------------------------------------------------------------
# Make the repository root importable so we reuse a single source of truth for
# subjects/levels instead of duplicating them in the UI.
# ---------------------------------------------------------------------------
_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

try:
    from backend.core.constants import STUDENT_LEVELS, SUBJECTS  # type: ignore
except Exception:  # pragma: no cover - fallback if backend package is absent
    SUBJECTS = [
        "Machine Learning",
        "Deep Learning",
        "Statistics",
        "Python for Data Science",
        "SQL",
        "Artificial Intelligence",
        "Data Science",
        "Other",
    ]
    STUDENT_LEVELS = ["Beginner", "Intermediate", "Exam Revision"]

from frontend.services.api_client import ApiClient, new_user_id  # noqa: E402

DEFAULT_SUBJECT = SUBJECTS[0]
DEFAULT_LEVEL = STUDENT_LEVELS[0]


def init_session_state() -> None:
    """Initialise Streamlit session state for the app (idempotent)."""
    import streamlit as st

    defaults = {
        "user_id": new_user_id(),
        "subject": DEFAULT_SUBJECT,
        "level": DEFAULT_LEVEL,
        "conversation_id": None,
        "thread": [],            # chat entries: {type: question|answer, ...}
        "pending_question": None,
        "last_error": None,
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def get_client() -> ApiClient:
    """Return an API client bound to the current session's user id."""
    import streamlit as st

    return ApiClient(user_id=st.session_state.get("user_id"))


def install_theme() -> None:
    """Inject the current stylesheet for the active page."""
    from frontend.styles import theme as theme_module

    theme_module = importlib.reload(theme_module)
    theme_module.inject_css()


def subjects() -> List[str]:
    return list(SUBJECTS)


def levels() -> List[str]:
    return list(STUDENT_LEVELS)
