# BolBodh — Samjho apni bhasha mein.

**A Hinglish AI learning studio for Indian college students — understands English, Hindi (Devanagari), Hinglish, and mixed queries, explains in clear Hinglish with technical terms kept in English, and tracks each learner’s understanding in a Personal Knowledge Graph (Learning DNA).**

React · Vite · TypeScript · Express · Google Gemini REST (with labelled offline Seed fallback)

---

## 1. What this repository actually runs

This repository is a **single full-stack Node.js + TypeScript application** serving both the React SPA (via Vite middleware in development or `dist/` in production) and the Express REST API on port **3000**.

> **Note:** An earlier revision used Python, Streamlit, FastAPI, and Supabase PostgreSQL. The active default branch has been migrated to **React + Vite + TypeScript + Express** with an **in-memory store** (`server/store.ts`). See [Status & Honest Limitations](#7-status--honest-limitations) for details.

### Core features
- **AI Chat (`src/views/ChatView.tsx`)** — Answers every doubt in a structured 4-section format:
  1. Simple Hinglish Explanation
  2. One Practical Example
  3. One Common Mistake
  4. One Practice Question
- **Learning DNA — Personal Knowledge Graph (`src/views/LearningDnaView.tsx`)** — Tracks concepts mastered, concepts misunderstood, repeated mistakes, confidence levels (0–100%), and automatically infers missing prerequisites across a directed concept graph (e.g., *Linear Regression* mastered while *Gradient Descent* struggles → flags *Derivatives & Chain Rule* as the missing prerequisite). Includes one-click jump into AI Chat with a targeted Hinglish prompt and a clearly labelled sample profile.
- **Doubt Autopsy — Root Cause Detection (`src/views/DoubtAutopsyView.tsx`)** — Runs a 6-step diagnostic loop on a student’s incorrect answer: identifies the misconception, asks one targeted diagnostic question, pinpoints the missing knowledge gap, teaches a concise Hinglish micro-lesson, and re-tests understanding—syncing results straight back into Learning DNA.
- **Weighted Multi-Signal Language Detection (`server/ai/languageDetector.ts`)** — Combines Devanagari script density, weighted Romanised Hindi grammar markers, SMS contractions, regional Hinglish expressions (Punjabi/Haryanvi/Mumbai/Bhojpuri cues), bigram phrases, homograph guards, and technical-sentence shielding. Returns calibrated confidence scores and an `isAmbiguous` flag.
- **Hierarchical Topic Taxonomy Classifier (`server/ai/subjectDetector.ts`)** — Replaces flat substring matching with a weighted topic taxonomy using word-boundary checks, multi-subject detection, top-3 ranked candidates, calibrated confidence, and automatic clarification questions when a doubt spans multiple subjects.
- **Executable Held-Out Evaluation (`server/evaluationService.ts`, `scripts/runEval.ts`)** — Runs a curated 28-question held-out benchmark (`server/evaluationBenchmark.ts`) comparing legacy baseline heuristics vs the upgraded language detector, weighted taxonomy classifier, 4-section validator, and technical term preservation. Live LLM human-graded scoring stays honestly marked **pending** until `GEMINI_API_KEY` is configured.
- **History, Saved Doubts, Feedback, Settings** — Full anonymous session support via `X-User-Id`.

---

## 2. The honesty rule

Every answer is explicitly labelled with its generation mode:

| Label | Meaning |
|---|---|
| **Live AI Model** | A real call to Gemini or an OpenAI-compatible provider succeeded. |
| **Fine-Tuned Model** | Reserved for a local checkpoint (disabled unless configured). |
| **Seed Demo Mode** | An **offline, template-based** fallback — clearly warned in the UI, never presented as live AI output. |

No evaluation scores are fabricated. Offline benchmark metrics are clearly tagged `offline_deterministic`, and live LLM correctness/naturalness remain `pending` until `GEMINI_API_KEY` is set.

---

## 3. Architecture & project structure

```
.
├─ server.ts                        # Express API + Vite middleware (dev) / static dist (prod) on :3000
├─ server/
│  ├─ config.ts                     # Env loader (inline comment stripping) & defaults
│  ├─ constants.ts                  # Subjects, student levels, feedback & language types
│  ├─ security.ts                   # Sanitisation, prompt-injection checks, AppError
│  ├─ rateLimit.ts                  # Per-user sliding window limiter
│  ├─ store.ts                      # In-memory store (conversations, messages, feedback, saved doubts)
│  ├─ learningDnaService.ts         # Knowledge graph engine & prerequisite gap inference
│  ├─ doubtAutopsyService.ts        # 6-stage root-cause misconception diagnostic engine
│  ├─ evaluationBenchmark.ts        # 28-item curated held-out test set
│  ├─ evaluationService.ts          # Real executable evaluator + baseline-vs-upgraded ablation
│  └─ ai/
│     ├─ languageDetector.ts        # Weighted multi-signal detector (Devanagari/Hinglish/regional/mixed)
│     ├─ subjectDetector.ts         # Weighted topic taxonomy + multi-subject clarification
│     ├─ promptBuilder.ts           # 4-section Hinglish prompt assembly
│     ├─ fewShotExamples.ts         # Curated Hinglish few-shot examples
│     ├─ outputValidator.ts         # 4-section parser + Hinglish ratio checks
│     ├─ seedAnswers.ts             # Labelled offline fallback template
│     └─ modelRouter.ts             # Gemini / OpenAI-compatible / Seed routing
├─ src/
│  ├─ App.tsx                       # App shell, compact top-left logo lockup, navigation
│  ├─ api.ts                        # Typed HTTP client for /api/v1/*
│  ├─ types.ts                      # Shared TypeScript interfaces
│  ├─ styles/theme.css              # Editorial teal, ivory & brass design system + motion
│  ├─ components/
│  │  ├─ BrandLogo.tsx              # Calibrated BolBodh logo lockups (emblem, mobile, crest)
│  │  └─ AnimatedNumber.tsx         # Smooth tabular-numeral counter (prefers-reduced-motion aware)
│  └─ views/
│     ├─ DashboardView.tsx          # Welcome crest, live stats, Learning DNA & Chat launch
│     ├─ LearningDnaView.tsx        # Interactive SVG knowledge graph & concept inspector
│     ├─ ChatView.tsx               # Hinglish chat with confidence & topic clarification notes
│     ├─ HistoryView.tsx            # Past conversations
│     ├─ SavedDoubtsView.tsx        # Bookmarked revision list
│     ├─ EvaluationView.tsx         # Live metrics + runnable held-out eval + ablation table
│     └─ SettingsView.tsx           # Subject/level defaults, health & session reset
├─ scripts/
│  └─ runEval.ts                    # CLI runner for `npm run eval`
├─ public/assets/aistudio/          # Brand logo asset
├─ package.json
├─ tsconfig.json
├─ vite.config.ts
└─ .env.example
```

---

## 4. Quick start

### Prerequisites
- **Node.js 22+** and **npm**
- Optional: a **Google Gemini API key** (`GEMINI_API_KEY`) for live AI answers

### Commands

```bash
npm install          # install dependencies
npm run dev          # start Express + Vite dev server on http://localhost:3000
npm run lint         # TypeScript type-check (tsc --noEmit)
npm run build        # production Vite build into dist/
npm run eval         # execute held-out evaluation benchmark & save latest_summary.json
```

Configure environment variables in `.env` (see `.env.example`):

```dotenv
PORT=3000
GEMINI_API_KEY=""            # leave blank for labelled Seed Demo Mode
GEMINI_MODEL="gemini-2.5-flash"
MODEL_PROVIDER="gemini"      # gemini | openai_compatible
ALLOW_SEED_MODE="true"
```

---

## 5. API reference

Base path: `/api/v1` (all endpoints except `/health` accept an `X-User-Id` UUID header).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Service status, LLM config, missing credentials |
| `POST` | `/chat` | Ask a doubt; returns 4-section answer + language/subject confidence & clarification metadata |
| `POST` | `/chat/followup` | Regenerate (`explain_more` / `more_example`) and record confusion signal for Learning DNA |
| `POST` | `/feedback` | Upsert thumbs up / down rating |
| `GET` | `/history` · `/history/:id` | List or open conversations |
| `DELETE` | `/history/:id` | Delete a conversation |
| `GET`/`POST` | `/saved` | List or save a doubt for revision |
| `DELETE` | `/saved/:id` | Remove a saved doubt |
| `GET` | `/metrics` | Live aggregate usage metrics |
| `GET` | `/learning-dna` | Compute personal knowledge graph, mastery, mistakes, and missing prerequisites |
| `POST` | `/learning-dna/concept` | Update concept confidence, status, or log a repeated mistake |
| `POST` | `/learning-dna/seed-example` | Load the clearly labelled sample profile |
| `DELETE` | `/learning-dna/reset` | Clear manual overrides / sample profile |
| `GET` | `/autopsy/cases` · `/autopsy/history` | List curated diagnostic cases or completed autopsy sessions |
| `POST` | `/autopsy/start` · `/diagnose` · `/retest` | Run the 6-stage Doubt Autopsy loop and sync outcomes to Learning DNA |
| `GET` | `/evaluation/summary` | Latest held-out benchmark summary & ablation comparison |
| `POST` | `/evaluation/run` | Execute the held-out benchmark and persist `evaluation/results/latest_summary.json` |

---

## 6. Evaluation benchmark (`npm run eval`)

The held-out benchmark (`server/evaluationBenchmark.ts`, **28 curated questions**) explicitly tests hard real-world cases:
- **Short Hinglish & SMS contractions** (`"overfitting kya?"`, `"joins smjhao"`, `"p-value mtlb?"`)
- **Regional Indian Hinglish expressions** (`kinna`, `dasso`, `bawa`, `kaiko`, `hamaar`, `tusi`)
- **Technical English sentences with brief Hindi grammar cues**
- **Multi-subject cross-cutting questions** (e.g., Pandas + SQL + Linear Regression, Bayes + Logistic Regression, RAG + Attention)
- **Devanagari Hindi & Mixed-script queries**

Latest measured offline execution (`v2.0-curated-28`, `n=28`):

| Metric | Legacy Baseline | Upgraded Pipeline |
|---|---|---|
| Language detection accuracy | 82.1% | **100.0%** |
| Subject top-1 accuracy | 78.6% | **100.0%** |
| Subject top-2 accuracy | — | **100.0%** |
| Multi-subject recall | — | **100.0%** |
| 4-section format adherence | — | **100.0%** |
| Technical term preservation | — | **100.0%** |

Re-run at any time via `npm run eval` or directly from the **Evaluation** view in the app.

---

## 7. Status & honest limitations

- **Persistence:** The active TypeScript server currently uses an **in-memory store** (`server/store.ts`). Data resets when the server restarts. No PostgreSQL database, SQL migrations, or RLS policies are executed by this server.
- **Live LLM:** Without `GEMINI_API_KEY` (or an OpenAI-compatible key), chat answers run in **Seed Demo Mode** (template-based offline answers, explicitly labelled).
- **Evaluation:** `offline_deterministic` runs validate language detection, subject taxonomy, multi-subject recall, format adherence, and latency. Human-graded correctness and Hinglish naturalness against a live LLM remain pending until live model credentials are provided and scored.
- **Educational disclaimer:** BolBodh is an educational assistant, not a replacement for textbooks, teachers, or official university material.
