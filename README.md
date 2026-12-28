<div align="center">

# 🎓 Hinglish AI Learning Assistant

**A production-quality AI tutor for Indian college students — understands Hinglish, answers in Hinglish, keeps technical terms in English.**

Streamlit UI · FastAPI backend · Google Gemini · Supabase PostgreSQL · evaluated, tested & deployable

</div>

---

## 1. What this is

Indian students think and ask doubts in **Hinglish** (Hindi + English mixed), but most AI
tools reply in formal English or pure Hindi. This project is an end-to-end learning
assistant that:

- **Understands** English, Hindi (Devanagari), Hinglish and mixed queries.
- **Replies** in natural, encouraging Hinglish while **preserving English technical terms**
  (gradient descent, overfitting, primary key, etc.).
- Answers every doubt using a **fixed 4-section format**:
  1. Simple Hinglish Explanation
  2. One Practical Example
  3. One Common Mistake
  4. One Practice Question
- Adapts depth to the learner's **level** (Beginner / Intermediate / Exam Revision) and
  **subject** (8 subjects).
- Persists **conversation history**, **feedback** and a **saved-doubts revision list**.
- Ships with a **real evaluation pipeline** (200-question held-out set, human rubric,
  ablation study) and an **evaluation dashboard**.

> **This is not a UI prototype.** It has a working backend, live LLM integration, database
> persistence, tests, CI and deployment config. Where external credentials are required
> (Gemini key, Supabase URL) the app degrades **visibly and honestly** — never silently.

---

## 2. The honesty rule (important)

Every answer is **labelled** with the model that produced it:

| Label | Meaning |
|---|---|
| **Live AI Model** | A real call to the hosted LLM (Gemini) succeeded. |
| **Fine-Tuned Model** | A local fine-tuned checkpoint answered (only when one is configured). |
| **Seed Demo Mode** | An **offline, template-based** fallback. Never presented as live output. |

Seed answers carry an explicit warning banner in the UI. The app **never** presents seed /
demo / hardcoded answers as live model output, and **no evaluation numbers are fabricated** —
the dashboards show "not run yet" until the pipeline is actually executed.

---

## 3. Architecture

```
Student
  │
  ▼
Streamlit  (frontend/)
  │  X-User-Id header (anonymous identity)
  ▼
FastAPI  (backend/)
  ├─ input validation            (Pydantic v2 schemas)
  ├─ language detection          (ai/language_detector.py)
  ├─ subject + level detection   (ai/subject_detector.py)
  ├─ safety / injection filter   (backend/core/security.py)
  ├─ rate limiting               (backend/core/rate_limit.py)
  ├─ prompt builder              (ai/prompt_builder.py)
  ├─ model router                (ai/model_router.py)
  │     ├─ Live provider   → Gemini REST adapter
  │     ├─ Fine-tuned      → local checkpoint (disabled until one exists)
  │     └─ Seed demo       → offline deterministic fallback
  ├─ output validation           (ai/output_validator.py)
  │     4 sections present? · Hinglish ratio · protected terms preserved?
  ▼
Supabase PostgreSQL  (SQLAlchemy 2.0 ORM + migrations/001_init.sql, RLS enabled)
  │
  ▼
Evaluation dashboard  (live metrics + held-out evaluation summary)
```

### Request lifecycle for `/api/v1/chat`

1. Anonymous user resolved/created from `X-User-Id`.
2. Rate limit checked (sliding window, per user).
3. Question sanitised + prompt-injection screened.
4. Language, subject and level detected (overrides are respected).
5. System + user prompt assembled (subject context, level instructions, few-shot, format, safety).
6. Model router picks the provider for the requested `mode`
   (`auto` → live if configured, else seed; `live` → live or error; `seed` → offline).
7. Answer validated: 4 sections parsed, Hinglish ratio measured, protected technical terms checked.
8. Conversation, messages and model telemetry (latency, tokens, cost) persisted.
9. Response returned with its `model_mode` label and any quality warnings.

---

## 4. Tech stack

| Layer | Choice |
|---|---|
| Language | Python 3.11+ (developed on 3.13) |
| Frontend | Streamlit (multipage via `st.navigation`) |
| Backend | FastAPI + Pydantic v2 |
| LLM | Google Gemini (free tier) via a provider-agnostic adapter |
| Database | Supabase PostgreSQL (SQLAlchemy 2.0 ORM) |
| Testing | pytest + pytest-cov |
| Lint | ruff |
| CI | GitHub Actions |
| Deploy | Docker · Render (backend) · Streamlit Community Cloud / HF Spaces (frontend) |

---

## 5. Project structure

```
.
├─ ai/                     # LLM-agnostic intelligence layer
│   ├─ language_detector.py    # English / Hindi / Hinglish / Mixed
│   ├─ subject_detector.py     # keyword-based subject resolution
│   ├─ prompt_builder.py       # dynamic system + user prompt assembly
│   ├─ few_shot_examples.py    # curated Hinglish examples
│   ├─ output_validator.py     # 4-section parsing + Hinglish/protected-term checks
│   ├─ seed_answers.py         # offline demo fallback (clearly labelled)
│   ├─ model_router.py         # live / finetuned / seed routing
│   └─ providers/              # base protocol, gemini, openai_compatible
├─ backend/
│   ├─ core/               # config, constants, logging, security, rate limit, exceptions
│   ├─ database/           # engine + session management
│   ├─ models/             # SQLAlchemy ORM models
│   ├─ schemas/            # Pydantic request/response models
│   ├─ services/           # business logic (chat, feedback, history, saved, metrics, eval)
│   ├─ api/v1/             # FastAPI routers (chat, feedback, history, saved, system)
│   └─ main.py             # FastAPI app factory, CORS, error handlers
├─ frontend/
│   ├─ app.py              # Streamlit entrypoint (st.navigation)
│   ├─ bootstrap.py        # path setup, session state, theme install
│   ├─ styles/theme.py     # premium dark-first CSS
│   ├─ components/         # cards, chat renderer, feedback row, sidebar
│   ├─ services/api_client.py  # the single HTTP client
│   └─ views/              # Dashboard, Chat, History, Saved Doubts, Evaluation, Settings
├─ dataset/                # schema + 200-question held-out test set
├─ evaluation/             # metrics, human rubric, evaluate runner, ablation
├─ migrations/001_init.sql # schema + RLS policies
├─ scripts/                # apply_migrations, build_dataset, make_eval_dataset
├─ tests/                  # pytest suite
├─ requirements.txt        # runtime deps
├─ requirements-ml.txt     # OPTIONAL ML extras (fine-tuning)
├─ Dockerfile · render.yaml · Procfile · .github/workflows/ci.yml
└─ .env.example
```

---

## 6. Quick start (local, Windows / macOS / Linux)

### 6.1 Prerequisites

- **Python 3.11+** (3.13 recommended; verify with `python --version`)
- A **Supabase** project (free tier) — for the PostgreSQL connection string
- A **Google Gemini API key** (free tier) — from <https://aistudio.google.com/app/apikey>

### 6.2 Setup

```powershell
# 1. Create and activate a virtual environment
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1        # Windows PowerShell
# source .venv/bin/activate          # macOS / Linux

# 2. Install runtime dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 3. Configure environment
Copy-Item .env.example .env          # then edit .env
```

Set at minimum in `.env`:

```dotenv
GEMINI_API_KEY="your-gemini-key"
SUPABASE_DB_URL="postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres"
ALLOW_SEED_MODE="true"
```

> The app **runs without these** (it will report the missing credentials in the sidebar and
> on the Settings page) but live answers and persistence require them.

### 6.3 Apply database migrations

```powershell
python scripts/apply_migrations.py
```

### 6.4 Run the backend

```powershell
uvicorn backend.main:app --reload --port 8000
# API docs: http://localhost:8000/docs
```

### 6.5 Run the frontend

In a **second terminal**:

```powershell
streamlit run frontend/app.py
# UI: http://localhost:8501
```

The frontend reads `BACKEND_BASE_URL` (default `http://localhost:8000`).

---

## 7. API reference

Base path: `/api/v1`. All endpoints (except `/health`) expect an `X-User-Id` header
(a UUID; one is generated automatically by the UI).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Service + dependency status, missing credentials, version |
| `POST` | `/chat` | Ask a doubt; returns a labelled 4-section answer |
| `POST` | `/chat/followup` | Regenerate: `explain_more` / `more_example` |
| `POST` | `/feedback` | Thumbs up/down (upsert, one row per message) |
| `GET` | `/history` | List conversations |
| `GET` | `/history/{id}` | Fetch one conversation with messages |
| `DELETE` | `/history/{id}` | Delete a conversation |
| `POST` | `/saved` | Bookmark an answer for revision |
| `GET` | `/saved` | List saved doubts |
| `DELETE` | `/saved/{id}` | Remove a saved doubt |
| `GET` | `/metrics` | Live aggregate usage metrics |
| `GET` | `/evaluation/summary` | Held-out evaluation + ablation summary |

Example:

```powershell
curl -X POST http://localhost:8000/api/v1/chat ^
  -H "Content-Type: application/json" ^
  -H "X-User-Id: 11111111-1111-1111-1111-111111111111" ^
  -d "{\"message\":\"Bhai gradient descent mein learning rate zyada ho toh kya hota hai?\",\"subject\":\"Machine Learning\",\"level\":\"Beginner\",\"mode\":\"auto\"}"
```

---

## 8. Database

- **Engine:** Supabase PostgreSQL (SQLite is **not** used).
- **ORM:** SQLAlchemy 2.0 typed models in `backend/models/orm.py`.
- **Schema:** `migrations/001_init.sql` (tables: `users`, `conversations`, `messages`,
  `feedback`, `model_logs`, `evaluation_results`, `saved_doubts`).
- **Security:** Row-Level Security is enabled with policies scoped to the current user
  (`auth.uid()` / a request GUC), plus a `set_updated_at()` trigger.
- **Migrations:** applied idempotently by `scripts/apply_migrations.py` (tracked in an
  `applied_migrations` ledger; dollar-quoted function bodies handled correctly).

---

## 9. Evaluation

The evaluation stack lives in `evaluation/` and is **fully runnable**; it ships **no
pre-filled numbers**.

- **Held-out test set:** `dataset/test/held_out_test.jsonl` — exactly **200 unique**
  questions (25 per subject across all 8 subjects).
- **Automatic metrics** (`evaluation/metrics.py`): language detection accuracy, Hinglish
  naturalness score, technical-term preservation, format/section adherence, latency, cost.
- **Human rubric** (`evaluation/human_rubric.py`): 1–5 scales for correctness, Hinglish
  naturalness, and helpfulness — for a manual review pass.
- **Ablation study** (`evaluation/ablation.py`):
  - **A** — base LLM, minimal prompt
  - **B** — + full engineered prompt
  - **C** — + few-shot examples
  - **D** — fine-tuned model (only when a checkpoint exists)
- **Runner:** `evaluation/evaluate.py` writes artifact JSON to `evaluation/results/`, which
  the Evaluation page reads. Until it is run, the dashboard honestly shows **"not run yet"**.

Metric targets are declared in `backend/services/evaluation_service.py`; a metric appears as
`reported` only when a real value exists.

---

## 10. Testing & CI

```powershell
ruff check .          # lint
pytest -q             # tests
pytest --cov         # with coverage
```

- The suite is **offline and deterministic**: database-backed tests skip when
  `SUPABASE_DB_URL` is unset, and live-LLM paths are monkeypatched (never called).
- GitHub Actions (`.github/workflows/ci.yml`) runs `ruff check .` then `pytest -q` on every
  push and pull request, with **no secrets required**.

---

## 11. Deployment

### Backend (Render — Docker)

`render.yaml` defines a free, Docker-based web service with a `/api/v1/health` health check.
Create a Render Blueprint from this repo, then set the secrets (`GEMINI_API_KEY`,
`SUPABASE_DB_URL`, `SUPABASE_*`, `CORS_ORIGINS`) in the Render dashboard. Build locally with:

```powershell
docker build -t hinglish-ai-backend .
docker run -p 8000:8000 --env-file .env hinglish-ai-backend
```

### Frontend (Streamlit Community Cloud / HF Spaces)

Point the host at `frontend/app.py` and set `BACKEND_BASE_URL` to the deployed backend URL
(via Streamlit secrets or environment), e.g.:

```toml
# .streamlit/secrets.toml
BACKEND_BASE_URL = "https://<your-backend>.onrender.com"
```

Also add the frontend origin to `CORS_ORIGINS` on the backend so browser requests succeed.

---

## 12. Security & privacy

- API keys live only in `.env` / platform secrets — **never** in source or the client.
- Anonymous, session-scoped identity via `X-User-Id`; no PII required.
- Input validation (Pydantic), question length limits, and prompt-injection screening.
- Per-user sliding-window rate limiting.
- RLS on the database so rows are scoped to their owner.
- Errors are normalised (no stack traces or secrets leaked to clients).

---

## 13. Configuration reference

All variables are documented in [`.env.example`](.env.example). Key ones:

| Variable | Purpose |
|---|---|
| `MODEL_PROVIDER` | `gemini` (default) or `openai_compatible` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Live model credentials & model id |
| `OPENAI_COMPATIBLE_*` | Optional OpenAI-compatible endpoint (OpenRouter, Together, vLLM) |
| `USE_FINETUNED_MODEL` / `FINETUNED_MODEL_PATH` | Enable a local fine-tuned checkpoint |
| `ALLOW_SEED_MODE` | Permit the offline demo fallback |
| `SUPABASE_DB_URL` | PostgreSQL connection string (persistence) |
| `BACKEND_BASE_URL` | Backend URL used by the frontend |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `RATE_LIMIT_PER_MINUTE` | Requests per user per minute |
| `MAX_QUESTION_CHARS` | Maximum question length |
| `EVAL_DATASET_PATH` / `EVAL_RESULTS_PATH` | Evaluation I/O paths |

---

## 14. Status & honest limitations

**Implemented and functional:** Hinglish/English/Hindi detection · subject & level adaptation ·
4-section answers · live Gemini integration · seed fallback (labelled) · conversation history ·
feedback · saved doubts · live metrics · evaluation dashboard · migrations + RLS · tests · CI ·
Docker/Render config · Streamlit Community Cloud/HF Spaces ready.

**Requires your credentials to be fully live:**
- `GEMINI_API_KEY` → real **Live AI Model** answers (otherwise the app shows seed/labeled mode).
- `SUPABASE_DB_URL` → persistence of history/feedback/saved doubts (otherwise read-only/offline).

**Intentionally not claimed:** the fine-tuned model (D) is wired but disabled until a
checkpoint exists; evaluation numbers stay empty until `evaluation/evaluate.py` is run.

---

## 15. License & ethics

Built as an **educational assistant** — not a replacement for textbooks, teachers, or
official university material. It does not claim to be an authority and encourages learners
to verify important facts with their course material.
