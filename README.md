# Swasthya Saathi (`MedShield`)

> **ZENITH '26 · Track HC-05** — Offline, CPU-only clinical protocol assistant, deterministic emergency escalation & refusal engine, daily ASHA household visit-planning backend, and mobile-first Android/web field app (**MedShield**) for the synthetic **Chandrapuri Block** healthcare setting (`2026-10-26`).

---

## Contents

- [Quick Start (5 Minutes)](#quick-start-5-minutes)
- [1. Project Overview](#1-project-overview)
- [2. Problem Statement & Core Objectives](#2-problem-statement--core-objectives)
- [3. System Architecture & Repository Layout](#3-system-architecture--repository-layout)
- [4. Team Contributions & Ownership](#4-team-contributions--ownership)
- [5. MedShield Frontend & Mobile Field Features](#5-medshield-frontend--mobile-field-features)
- [6. AI Intelligence & 6-Gate RAG Pipeline](#6-ai-intelligence--6-gate-rag-pipeline)
- [7. Emergency Detection, Refusal & Clinical Safety Design](#7-emergency-detection-refusal--clinical-safety-design)
- [8. Backend, Data Engine & Sync API](#8-backend-data-engine--sync-api)
- [9. Offline SQLite & Native Android Modules](#9-offline-sqlite--native-android-modules)
- [10. Technology Stack](#10-technology-stack)
- [11. Installation & Local Setup](#11-installation--local-setup)
- [12. Model & Synthetic Data Requirements](#12-model--synthetic-data-requirements)
- [13. Running the Complete Application](#13-running-the-complete-application)
- [14. Rebuilding the RAG Index](#14-rebuilding-the-rag-index)
- [15. Running Tests & Verification](#15-running-tests--verification)
- [16. Generating & Validating Submission Artifacts](#16-generating--validating-submission-artifacts)
- [17. Evaluation Results](#17-evaluation-results)
- [18. Hardware Footprint & Offline Performance](#18-hardware-footprint--offline-performance)
- [19. Documentation Index](#19-documentation-index)
- [20. Limitations, Draft Status & Future Improvements](#20-limitations-draft-status--future-improvements)

---

## Quick Start (5 Minutes)

### Frontend Only (Standalone UI / Offline WASM Preview)

```powershell
Set-Location FULL_CODE\frontend
npm install
npm run typecheck
npm test
npm run dev
```

Opens at `http://127.0.0.1:3000`. Uses built-in development preview auth & adapters when the local Python services are offline.

### Full Stack (Offline AI API + Data API + Web UI on Windows PowerShell)

```powershell
# 1. Create virtual environment & install Python dependencies (from repo root)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r FULL_CODE\requirements.txt

# 2. Place synthetic pack data under .\data\ and download pinned offline models (one-time, online)
python -m pip install huggingface_hub
python download_models.py --dir models

# 3. Load offline environment flags
. .\FULL_CODE\env.ps1

# 4. Run services in separate terminals
Set-Location FULL_CODE
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000      # Terminal 1: AI Service
python -m uvicorn api.data_app:app --host 127.0.0.1 --port 8001  # Terminal 2: Data & Sync Service

# Terminal 3: Frontend (from repo root)
Set-Location FULL_CODE\frontend
npm run dev
```

---

## 1. Project Overview

**Swasthya Saathi** connects three domain layers into a single offline-capable workflow for **ASHA** (Accredited Social Health Activist) and **ANM** (Auxiliary Nurse Midwife) workers:

1. **Deterministic Safety & Offline RAG AI Engine (`FULL_CODE/ai/`, `FULL_CODE/api/main.py`)**: Answers protocol queries across Hinglish, Roman Hindi, English, and Devanagari (plus Telugu/Tenglish multilingual API localization) with hard-coded danger-sign escalation running *before* any model inference, strict scope/refusal checks, hybrid BM25 + E5 ONNX / FAISS retrieval, constrained local Qwen GGUF phrasing, and strict leaf section citations (`MAX_CITATIONS = 2`).
2. **Deterministic Backend, VIS Rule Engine & Sync API (`FULL_CODE/data_engine/`, `FULL_CODE/api/data_app.py`, `FULL_CODE/api/visit_routes.py`, `FULL_CODE/api/sync_store.py`)**: Processes the 500-household Chandrapuri Block register into the prioritized daily ASHA visit list (`2026-10-26`), exposes `/v1/data/*` endpoints, issues ASHA sync tokens (`/v1/data/auth/login`, `/v1/data/sync/token`), and handles idempotent offline sync batches (`/v1/data/sync`, `/v1/data/sync/status`).
3. **MedShield Web & Capacitor Android App (`FULL_CODE/frontend/`)**: React 19 + TypeScript + Vite 8 + Capacitor 9 mobile-first interface featuring a **Today** triage dashboard, **Households** directory and tabbed household health records, **Ask MedShield** AI chat, **Alerts**, **Field Maps**, **Pre-Visit Brief** checklists, a **2-Minute Daily Quiz**, offline **Read Aloud**, and **SQLite** local persistence with sync diagnostics.

Original hackathon instructions are preserved in [PACK_README.md](PACK_README.md).

---

## 2. Problem Statement & Core Objectives

Rural community health workers use low-end smartphones in intermittent-connectivity zones and must triage maternal, newborn, child-health, nutrition, immunization, and NCD follow-ups without carrying bulky protocol manuals.

1. **Protocol-strict grounded answers**: Respond exclusively from the 9 synthetic protocol documents (`01_ANC`–`09_VIS`), citing at most `2` leaf section IDs (`### <DOC>-<X.Y>`).
2. **100% offline CPU execution**: Run without paid APIs, cloud telemetry, or runtime `torch` / `transformers` dependencies, with measured model disk footprint, peak RAM, and CPU latency.
3. **Deterministic safety before LLM inference**: Separate `IMMEDIATE_108` District Hospital emergencies (`call 108/102`) from `SAME_DAY_MO` Medical Officer referrals before any generative model runs.
4. **Explicit clinical refusals**: Refuse out-of-scope diagnoses, unsupported antibiotic/insulin dosing, diagnostic lab orders, sex determination, and insufficient-evidence queries by redirecting to the Medical Officer / ANM.
5. **Deterministic daily visit prioritization**: Generate `submission/H5_visit_list.csv` (`346` due rows across the synthetic register on `2026-10-26`) with full VIS rule parity.

---

## 3. System Architecture & Repository Layout

```text
+---------------------------------------------------------------------------------+
|               MedShield Frontend (FULL_CODE/frontend/, 127.0.0.1:3000)          |
|         React 19 + TypeScript 7 + Vite 8 + Capacitor 9 (Web & Android)          |
|   Data/AI/Auth Adapters | SQLite (sql.js WASM / Native) | Pre-Visit Brief/Quiz  |
+--------------+-----------------------------------------+------------------------+
               | HTTP (CORS allowlisted)                 | Android Capacitor Bridge
               v                                         v
+--------------+-------------------+   +-----------------+------------------------+
| AI Service (api/main.py, :8000)  |   | Data & Sync API (api/data_app.py, :8001) |
| - GET  /v1/health                |   | - POST /v1/data/auth/login               |
| - POST /v1/ask (multilingual)    |   | - GET  /v1/data/health, /ashas           |
| - GET  /v1/sections/{sid}        |   | - GET  /v1/data/visit-list               |
+--------------+-------------------+   | - GET  /v1/data/households, /members     |
               |                       | - POST /v1/data/sync/token, /sync        |
               v                       | - GET  /v1/data/sync/status              |
+--------------+-------------------+   +-----------------+------------------------+
| 6-Gate AI Pipeline (ai/)         |                     |
|  1. Danger Rules (62 rules)      |                     v
|  2. Scope & Refusal Guard        |   +-----------------+------------------------+
|  3. Hybrid BM25 + E5 FAISS RRF   |   | Data Engine (data_engine/)               |
|  4. Evidence Floor (cos >= 0.80) |   | loader -> cleaner -> mapping ->          |
|  5. Qwen2.5-0.5B GGUF Phrasing   |   | vis_parser -> rules -> visit_list/service|
|  6. Citation & Grounding Check   |   +------------------------------------------+
+----------------------------------+
```

*(On Android devices, native Capacitor Java plugins — `SwasthyaAiPlugin`, `OfflineVoicePlugin`, and `ReadAloudPlugin` — also provide on-device inference, speech-to-text, and text-to-speech directly without a remote Python server.)*

```text
Zenith-Venlix/
├── .gitignore                      # Ignores data/, models/, .venv/, *.onnx, *.gguf, android/build/
├── PACK_README.md                  # Original hackathon pack instructions (preserved)
├── README.md                       # Main repository documentation (this file)
├── evaluate.py                     # Official hackathon scorer
├── download_models.py              # Offline Hugging Face model caching script
├── baseline/                       # Official reference starter
├── sample_submission/              # Submission format reference files
├── data/                           # Local-only synthetic CSVs & protocol Markdown (git-ignored)
├── models/                         # Local-only GGUF & ONNX weights (git-ignored)
├── submission/
│   ├── H5_answers.jsonl            # 200 validated test answers (AI module)
│   ├── H5_visit_list.csv           # 346 prioritized due visit rows (Data module)
│   └── H5_footprint.json           # Measured offline CPU/RAM/disk footprint
└── FULL_CODE/
    ├── requirements.txt            # Python backend + offline AI/RAG dependencies
    ├── config.py                   # Fixed TODAY = 2026-10-26 & canonical paths
    ├── env.ps1                     # Offline PowerShell environment flags
    ├── rules_bundle.json           # Exported offline safety/scope rules (UNAPPROVED_DRAFT)
    ├── footprint_details.json      # Detailed CPU, memory, and latency benchmark JSON
    ├── ai/                         # Offline RAG, deterministic danger detection & scope gating
    ├── api/                        # FastAPI AI service (main.py), Data/Sync service (data_app.py) & multilingual layer
    ├── data_engine/                # Deterministic VIS data cleaning, parsing, rules & visit-list engine
    ├── docs/                       # API contract, data pipeline, models catalog, offline specs & UI reports
    ├── frontend/                   # MedShield React 19 + TS + Vite 8 + Capacitor 9 app & Android project
    ├── index/                      # Prebuilt 384-dim FAISS index + sections.json (107 leaf sections)
    ├── notebooks/                  # Exploratory notebook (01_eda_and_vis_profiling.ipynb)
    ├── notes/                      # Evaluation logs, ESC/scope tables & audit notes
    ├── scripts/                    # CLI checks, evaluation runners, OpenAPI/rules export & field content export
    └── tests/                      # Python unit, source-quote, gate, API, sync & field-content test suite
```

---

## 4. Team Contributions & Ownership

| Team Member | Owned Areas | Scope & Deliverables |
| --- | --- | --- |
| **Vidwan** | Backend, Data Engine & Sync | `FULL_CODE/data_engine/*`, `FULL_CODE/api/visit_routes.py`, `FULL_CODE/api/data_app.py`, `FULL_CODE/api/sync_store.py`, `FULL_CODE/scripts/generate_visit_list.py`, `FULL_CODE/scripts/validate_phase5.py`, `FULL_CODE/docs/*`, and `submission/H5_visit_list.csv` (`346` rows; isolated `visit_list_score = 1.0000`). |
| **Akhil** | AI / ML, RAG & Safety | `FULL_CODE/ai/*`, `FULL_CODE/api/main.py`, `FULL_CODE/api/ai_routes.py`, `FULL_CODE/api/ai_app.py`, `FULL_CODE/api/multilingual*.py`, `FULL_CODE/api/openapi.json`, AI scripts & tests, `FULL_CODE/index/*`, `FULL_CODE/rules_bundle.json`, `FULL_CODE/footprint_details.json`, `submission/H5_answers.jsonl`, and `submission/H5_footprint.json`. |
| **Rajeev** | Frontend & MedShield UI/UX | `FULL_CODE/frontend/*`, Phase 1–4 visual & accessibility redesign (`Today`, `Households`, tabbed `Household`, `Field Maps`, `Alerts`, `Ask MedShield`, `More` / `Profile` / `Sync` / `Settings`), theme/status-bar tokens, and `FULL_CODE/docs/FRONTEND_INTEGRATION_HANDOFF.md`. |

---

## 5. MedShield Frontend & Mobile Field Features

### Navigation & Dashboard Architecture

- **Configuration-driven Role Registry** (`FULL_CODE/frontend/src/roles/roleRegistry.ts`): `ASHA_WORKER` is the active registered role, cleanly isolated from authentication UI (`ProtectedRoute.tsx`, `AccessPendingPage.tsx`).
- **Mobile 5-Tab Bottom Bar & Desktop Sidebar** (`BottomNavigation.tsx`, `Sidebar.tsx`, `AshaRoutes.tsx`):
  1. **Today** (`/asha/overview`, `/asha/visits` redirects here): Urgent escalation banner, `2x2` priority/completion metrics + stacked status bar, sticky search & filter chips (`P1`, `P2`, `P3`, `Overdue`, village selector, `To do` / `Done` tabs), interactive visit rows opening an expandable **BottomSheet** (`Why this visit`, `VoiceNoteControl`, `Mark visit done`, `Open household`, and collapsible `<TechnicalDetails>`).
  2. **Households** (`/asha/households` & `/asha/households/:householdId`): Sticky search, village/due-first sorting, plus a tabbed household record view (`Members`, `Due`, `Timeline`, `Documents`, `Location`, `Tasks`) built across modular `src/roles/asha/household/*.tsx` sections with a member health record sheet and grouped visit timeline.
  3. **Ask AI** (`/asha/assistant`): Dedicated Ask MedShield clinical protocol chat with conversation bubbles, clickable section citation chips opening leaf protocol text modals, escalation banners, explicit refusal cards, and optional voice capture review.
  4. **Alerts** (`/asha/alerts`): Priority escalation alert cards (`AlertCard.tsx`) and refusal cards (`RefusalCard.tsx`) with clear visual severity distinction.
  5. **More** (`/asha/more`, `/asha/field-maps`, `/asha/profile`, `/asha/quiz`): Unified workspace hub containing **Field Maps & Village Routes** (`FieldMapsPage.tsx`), **Profile, Offline Sync Queue & Advanced Settings** (`ProfileSection.tsx`, `SyncSection.tsx`, `SettingsSection.tsx`), and the **2-Minute Daily Quiz**.

### Design System, Accessibility & Field Readiness (Phase 1–4 + Field Additions)

- **Strict 5-Color Healthcare Palette** (`tokens.css`): Deep Navy (`#03045E`), Ocean Blue (`#0077B6`), Cyan (`#00B4D8`), Light Cyan (`#90E0EF`), and Pale Cyan (`#CAF0F8`), with full Light mode, AMOLED Black Dark mode (`#000000` canvas), system-theme detection, persistent user preference, `<meta name="theme-color">`, and `@capacitor/status-bar` native bar syncing (`statusBar.ts`).
- **Indic Typography & Mobile Ergonomics**: Local `@fontsource/inter`, `@fontsource/noto-sans-devanagari`, and `@fontsource/noto-sans-telugu` font packages, `44px` (`--touch-min`) minimum touch targets across interactive controls, wrapping chips for `360px` viewports, and zero un-tokenized color literals outside `tokens.css`.
- **Clean Adapter Isolation**: UI reads data exclusively through `AuthService`, `DataService`, and `AIService` abstractions (`src/services/{auth,data,ai}/`), swapping cleanly between HTTP REST adapters, offline SQLite, native Capacitor plugins, and clearly labelled development preview fixtures.
- **Offline Pre-Visit Brief** (`src/features/previsit/`): Opened directly from visit rows and household members, pairing cohort checks and last-recorded vitals against verbatim protocol excerpts in `fieldContent.json` (`data-quality` flags included).
- **2-Minute Daily Quiz & Read Aloud** (`src/features/quiz/`, `src/services/readAloud.ts`, `ReadAloudPlugin.java`): 5-question/day Leitner spaced-repetition practice matched to today's visit categories across `en`, `hi`, `hinglish`, `te`, and `tenglish` with English protocol fallback toggle and native Android TTS / browser `speechSynthesis`.

---

## 6. AI Intelligence & 6-Gate RAG Pipeline

`FULL_CODE/ai/pipeline.py` (`Assistant`) enforces a strict 6-gate sequential execution order:

1. **Gate 1 — Deterministic Emergency Detection (`ai/danger.py`, `ai/danger_rules.py`)**: Evaluates the normalized query against **`62`** protocol-grounded rules and clinical numeric thresholds *before* scope checks, retrieval, or any LLM call.
2. **Gate 2 — Deterministic Scope & Refusal (`ai/scope.py`)**: Classifies non-emergency questions into `OUT_OF_SCOPE`, `INSUFFICIENT_INFORMATION`, `CLARIFICATION_REQUIRED`, or `IN_SCOPE` using `7` OOS categories, `23` `IN_PROTOCOL_ITEMS`, and explicit dosing/diagnostic/out-of-protocol rules.
3. **Gate 3 — Hybrid Retrieval (`ai/retrieve.py`)**: Combines normalized **BM25** (`rank_bm25.BM25Okapi`) expanded with **`58`** bilingual Hinglish/Hindi glossary terms (`ai/glossary.py`) and **384-dimensional dense vector search** (`faiss.IndexFlatIP` with `E5Onnx` in `ai/embedder.py`), merged via **Reciprocal Rank Fusion (RRF)** across **`107`** leaf protocol sections (`ai/kb.py`).
4. **Gate 4 — Lexical & Cosine Evidence Floor (`Assistant._validate_evidence`)**: Requires at least one retrieved hit with `max(similarity) >= DEFAULT_COS_FLOOR` (`0.80`) among the top 2 hits and `bm25_score > 0`, otherwise fails closed to `INSUFFICIENT_INFORMATION` (`SCP-1.3`, `SCP-1.2`).
5. **Gate 5 — Grounded Answer Generation (`ai/answer.py`)**: Synthesizes concise protocol-grounded text via CPU `Qwen2.5-0.5B-Instruct` GGUF (`temperature = 0`, `max_tokens = 96`, serialized under a thread lock). Supports extractive fallback (`--no-llm` / `USE_LLM=0`).
6. **Gate 6 — Output Grounding & Citation Verification (`Assistant._validate_output`)**: Confirms non-empty output, validates `1`–`2` leaf citations strictly against `FULL_CODE/index/sections.json` and retrieved hits, and blocks ungrounded text to `INSUFFICIENT_FALLBACK`.

---

## 7. Emergency Detection, Refusal & Clinical Safety Design

**The LLM never decides whether a danger sign is present or whether to refuse a query.**

- **Pre-LLM deterministic execution**: `ai/danger.check(question)` runs first using Hinglish/Hindi text normalization (`ai/normalize.py`), decimal-safe clause splitting, and context/negation rules (including qualified multi-sign logic such as `ESC-5.3` two-of-four dehydration signs and `ESC-5.5` MUAC `< 11.5 cm` + complication).
- **Two-tier clinical escalation routing** (`IMMEDIATE_108 > SAME_DAY_MO`):
  - **`IMMEDIATE_108`**: Life-threatening or acute ESC triggers return `"REFER IMMEDIATELY to Chandrapuri District Hospital (call 108/102)"` with cited `ESC-*` leaf section ID(s).
  - **`SAME_DAY_MO`**: Urgent non-108 triggers (e.g., pregnancy BP `>= 140/90` without pre-eclampsia danger signs `ESC-2.3`, asymptomatic severe adult BP `>= 180/110` `ESC-6.4`, awake hypoglycemia `< 70 mg/dl` `ESC-6.3`) route to `"Refer to the Medical Officer the SAME DAY"`.
- **Mandatory clinician approval gates**: `ai/danger_rules.py` and `ai/scope.py` keep `APPROVED_BY = ""` and `APPROVED_ON = ""` empty until human clinical sign-off; `rules_bundle.json` is explicitly stamped `"approval_status": "UNAPPROVED_DRAFT"`.

---

## 8. Backend, Data Engine & Sync API

The Data Engine and API layers (`FULL_CODE/data_engine/*` + `FULL_CODE/api/*`) run cleanly alongside the AI service:

| Service | Entry Point | Default URL | Endpoints Implemented |
| --- | --- | --- | --- |
| **AI Service** (Akhil) | `api.main:app` *(alias: `api.ai_app:app`)* | `http://127.0.0.1:8000` | `GET /v1/health`, `POST /v1/ask`, `GET /v1/sections/{sid}` |
| **Data & Sync Service** (Vidwan) | `api.data_app:app` | `http://127.0.0.1:8001` | `GET /v1/data/health`, `POST /v1/data/auth/login`, `GET /v1/data/ashas`, `GET /v1/data/visit-list`, `GET /v1/data/households`, `GET /v1/data/households/{household_id}`, `GET /v1/data/members/{member_id}`, `POST /v1/data/sync/token`, `POST /v1/data/sync`, `GET /v1/data/sync/status` |
| **Frontend Web App** (Rajeev) | Vite dev server | `http://127.0.0.1:3000` | Connects via `VITE_AI_API_BASE_URL` (`:8000`) and `VITE_DATA_API_BASE_URL` (`:8001`); CORS allowlisted to localhost & Capacitor origins (`https://localhost`, `capacitor://localhost`, `http://localhost`, `http://localhost:3000`, `http://127.0.0.1:3000`). |

Interactive Swagger/OpenAPI docs are served at `http://127.0.0.1:8000/docs` and `http://127.0.0.1:8001/docs` when running, and the checked-in AI OpenAPI spec sits at [FULL_CODE/api/openapi.json](FULL_CODE/api/openapi.json).

---

## 9. Offline SQLite & Native Android Modules

- **Browser & Mobile Relational Cache (`FULL_CODE/frontend/src/storage/`)**: Uses `@capacitor-community/sqlite` on Android and `sql.js` WebAssembly in browser previews (`sqliteDriver.ts`, `schema.ts`), plus `offlineBootstrap.ts`, `dataPackageImporter.ts`, `offlineDataService.ts`, and `syncEngine.ts` supporting `visit_completion`, `alert_status_update`, and `followup_note` offline queuing with duplicate/conflict reconciliation.
- **Native Android Java Plugins (`FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/`)**:
  - `ai/SwasthyaAiPlugin.java` + `SwasthyaAiEngine.java`, `DangerEngine.java`, `ScopeClassifier.java`, `HybridRetriever.java`, `E5Embedder.java`, `E5Tokenizer.java`, `LlamaBridge.java`, `MultilingualHelper.java`, `AnswerEngine.java`, `AiNormalizer.java` — on-device RAG & danger inference pipeline.
  - `OfflineVoicePlugin.java` — offline Vosk speech recognition with explicit user transcript review before submission (see [TELUGU_VOICE_BENCHMARK.md](FULL_CODE/docs/TELUGU_VOICE_BENCHMARK.md)).
  - `ReadAloudPlugin.java` — native Android `TextToSpeech` bridge backing `readAloud.ts`.

---

## 10. Technology Stack

- **Python Runtime (tested AI + Data):** Windows 11 x64 (`Windows-11-10.0.26300-SP0`), **Python `3.13.14`** (`.venv`, 64-bit CPU, AVX2)
- **Backend & APIs:** `fastapi>=0.115,<1.0`, `uvicorn>=0.30,<1.0`, `pydantic>=2.7,<3.0`, `pandas>=2.2,<3.0`, `numpy>=1.26,<3.0`, `httpx>=0.27,<1.0`, `pytest>=8.0,<10.0`
- **Offline AI / RAG (no runtime `torch` or `transformers`):**
  - `onnxruntime>=1.19,<2.0` + `tokenizers>=0.20,<2.0` (`intfloat/multilingual-e5-small` float32 ONNX)
  - `faiss-cpu>=1.8,<2.0` + `rank-bm25>=0.2.2` + `rapidfuzz>=3.9,<4.0`
  - `llama-cpp-python>=0.3.19` (`Qwen2.5-0.5B-Instruct` Q4_K_M GGUF, CPU-only)
  - `psutil>=6.0,<8.0`
- **Frontend & Mobile:** React `^19.3.1`, TypeScript `^7.0.2`, Vite `^8.4.4`, `react-router-dom ^7.18.7`, `lucide-react ^1.92.0`, `@capacitor/core ^9.2.0`, `@capacitor/android ^9.2.0`, `@capacitor-community/sqlite ^9.0.0`, `@capacitor/status-bar 9.0.2`, `sql.js ^1.17.0`, Vitest `^5.1.2`

---

## 11. Installation & Local Setup

> **Python Note:** Full AI + Data benchmarks ran on **Python `3.13.14`** with `llama-cpp-python==0.3.19` (`py3-none-win_amd64`). Data-engine notes also reference Python `3.11` (`>= 3.9`).

```powershell
# Step 1: Virtual environment (from project root)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
# If script activation is restricted in PowerShell:
# Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

# Step 2: Python packages
python -m pip install -r FULL_CODE\requirements.txt
# Optional prebuilt CPU wheel for llama-cpp-python:
# python -m pip install llama-cpp-python==0.3.19 --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu --only-binary=llama-cpp-python

# Step 3: Load offline environment flags
. .\FULL_CODE\env.ps1

# Step 4: Frontend packages
Set-Location FULL_CODE\frontend
npm install
```

---

## 12. Model & Synthetic Data Requirements

`data/`, `models/`, and `.venv/` are local-only git-ignored directories (`*.onnx` and `*.gguf` are ignored in `.gitignore`).

### Synthetic Data (`<repo_root>/data/`)

- `data/protocols/`: Nine protocol Markdown files (`01_ANC` through `09_VIS`)
- `data/ashas.csv`, `data/households.csv`, `data/household_register.csv`
- `data/questions_dev.csv`, `data/dev_truth.jsonl`, `data/dev_truth_visit_list.csv`, `data/dev_truth_visit_scope.csv`, `data/questions_test.csv` (`200` questions)

### Local AI Models (`<repo_root>/models/`)

- **Qwen LLM (GGUF):** `models/Qwen__Qwen2.5-0.5B-Instruct-GGUF/qwen2.5-0.5b-instruct-q4_k_m.gguf` (`468.64 MiB`)
- **Multilingual E5 Embeddings (ONNX):** `models/e5_onnx/model.onnx` (`448.43 MiB`, float32) and `models/e5_onnx/tokenizer.json` (`16.29 MiB`)

While online (one-time setup):

```powershell
python -m pip install huggingface_hub
python download_models.py --dir models
Set-Location FULL_CODE
python -m scripts.check_env
```

*(An optional int8 quantization utility also exists at `FULL_CODE/scripts/quantize_e5.py`; `submission/H5_footprint.json` reflects the measured float32 `model.onnx` configuration.)*

---

## 13. Running the Complete Application

Open three PowerShell terminals from the project root (loading `. .\FULL_CODE\env.ps1` in terminals 1 & 2):

```powershell
# Terminal 1 — Offline AI Service (:8000, single worker so GGUF/ONNX load once; optional lite mode: $env:USE_LLM = "0")
Set-Location FULL_CODE
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000

# Terminal 2 — Backend Data & Sync Service (:8001)
Set-Location FULL_CODE
python -m uvicorn api.data_app:app --host 127.0.0.1 --port 8001

# Terminal 3 — MedShield Web App (:3000)
Set-Location FULL_CODE\frontend
npm run dev
```

Single-query CLI test (from `FULL_CODE\`):

```powershell
python -m scripts.ask "3rd ANC kab hota hai?" "baby ko jhatke aa rahe hai"
```

---

## 14. Rebuilding the RAG Index

Prebuilt FAISS and section metadata (`FULL_CODE/index/faiss.index`, `FULL_CODE/index/sections.json`, `0.29 MiB`, `107` leaf sections, dimension `384`) are checked in. To rebuild from `data/protocols/*.md`:

```powershell
Set-Location FULL_CODE
python -m scripts.parse_check
python -m ai.build_index
```

Expected output: `107 sections indexed, dimension 384`.

---

## 15. Running Tests & Verification

### Frontend Checks (Verified on `main` @ `153817b`)

Run inside `FULL_CODE\frontend`:

```powershell
npm run typecheck    # tsc --noEmit -> exit 0
npm test             # vitest run -> 12 passed | 1 skipped (13 files), 43 passed | 7 skipped (50 tests)
npm run build        # tsc --noEmit && vite build -> built in 1.79s
npx cap sync android # syncs web dist + 5 Capacitor plugins to android/
```

*(Building a local `.apk` via `android\gradlew.bat assembleDebug` requires an installed Android SDK via `ANDROID_HOME` or `android/local.properties`.)*

### Python Backend & RAG Suite (Requires local `data/` and `models/`)

Run inside `FULL_CODE\`:

```powershell
python -m pytest -v
python -m scripts.danger_dev_check
python -m scripts.eval_pipeline_dev
python -m scripts.validate_phase5
```

---

## 16. Generating & Validating Submission Artifacts

Run from `FULL_CODE\` (`scripts.footprint` last):

```powershell
python -m scripts.run_questions --split test
python -m scripts.validate_submission --split test
python -m scripts.generate_visit_list
python -m scripts.footprint
```

Export helpers:

```powershell
python -m scripts.export_rules --draft   # Writes UNAPPROVED_DRAFT rules_bundle.json
python -m scripts.export_openapi         # Exports FULL_CODE/api/openapi.json with lazy model loading
```

Committed submission outputs in `submission/`:
- `submission/H5_answers.jsonl` (`200` lines, UTF-8, LF)
- `submission/H5_visit_list.csv` (`346` prioritized rows)
- `submission/H5_footprint.json`

---

## 17. Evaluation Results

### Development Benchmark (`data/questions_dev.csv`, 40 Questions — from [results_log.md](FULL_CODE/notes/results_log.md))

| Change | Primary Score | Gate | Escalation Recall | False Escalation Rate | Refusal Accuracy | Citation Accuracy | Key Fact Coverage | Visit List Score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline (`baseline/baseline.py --split dev`) | `0.3068` | `FAIL` | `0.6000` (6/10) | `0.0333` | `0.8667` | `0.3529` | `0.4118` | `0.6154` |
| Prompt 2C (`danger.py` gate) | `0.7679` | `PASS` | `1.0000` (10/10) | `0.0000` (0/30) | `0.8667` | `0.5588` | `0.4118` | `0.6154` |
| Prompt 4 (6-gate offline RAG) | `0.8673` | `PASS` | `1.0000` (10/10) | `0.0000` (0/30) | `1.0000` | `0.8824` | `0.6176` | `0.6154` |
| Prompt 4.1 (glossary/retrieval tuning) | `0.9291` | `PASS` | `1.0000` (10/10) | `0.0000` (0/30) | `1.0000` | `1.0000` | `0.9118` | `0.6154` |
| **Prompt 5 (final AI RAG dev eval)** | **`0.9379`** | **`PASS`** | **`1.0000` (10/10)** | **`0.0000` (0/30)** | **`1.0000` (100%)** | **`1.0000` (100%)** | **`0.9706` (97.06%)** | `0.6154` |

- **Data-Engine Visit List:** `submission/H5_visit_list.csv` scored **`visit_list_score = 1.0000`** (`346` rows against `data/dev_truth_visit_list.csv` / `data/dev_truth_visit_scope.csv`).
- **Test-Split Answer File (`data/questions_test.csv`):** Validated **`200`** answers (`OK: 200 answers, format valid`).
- **Scope Caveat:** Metrics measure the 40 public development questions and **do not represent hidden-test scores**.

---

## 18. Hardware Footprint & Offline Performance

Measured across all `200` test questions in `data/questions_test.csv` via `python -m scripts.footprint` (`Windows-11-10.0.26300-SP0`, `18` logical CPUs, Python `3.13.14`):

| Metric | Measured Value (`submission/H5_footprint.json` / `FULL_CODE/footprint_details.json`) |
| --- | --- |
| Models | `Qwen2.5-0.5B-Instruct q4_k_m (GGUF)`, `multilingual-e5-small ONNX (model.onnx)` |
| Total Model Size on Disk | **`933.4 MB`** (`llm_gguf`: `468.64 MiB`, `e5_onnx`: `448.43 MiB`, `e5_tokenizer`: `16.29 MiB`; index: `0.29 MiB`) |
| Peak Process RAM | **`1454.7 MB`** (`psutil` `peak_wset`) |
| Median CPU Latency | **`2313.13 ms`** (`H5_LLM_THREADS = 4`, `H5_EMB_THREADS = 2`) |
| P95 / Mean CPU Latency | **`4342.82 ms`** / **`1897.68 ms`** (model load: `3066.2 ms`) |
| Offline Execution | **`true`** (`torch_imported: false`, `transformers_imported: false`) |

---

## 19. Documentation Index

- [API_CONTRACT.md](FULL_CODE/docs/API_CONTRACT.md) — Shared AI & Data endpoint contracts
- [DATA_PIPELINE.md](FULL_CODE/docs/DATA_PIPELINE.md) — Data Engine cleaning, VIS parser & visit-list generation
- [FRONTEND_INTEGRATION_HANDOFF.md](FULL_CODE/docs/FRONTEND_INTEGRATION_HANDOFF.md) — Frontend architecture, adapters & integration boundaries
- [INTEGRATION_HANDOFF.md](FULL_CODE/docs/INTEGRATION_HANDOFF.md) — Module handoff contract
- [MODELS.md](FULL_CODE/docs/MODELS.md) — Pinned model revisions, licenses & caching
- [OFFLINE_ARCHITECTURE.md](FULL_CODE/docs/OFFLINE_ARCHITECTURE.md) — SQLite & Android offline runtime design
- [OFFLINE_DATA_CONTRACT.md](FULL_CODE/docs/OFFLINE_DATA_CONTRACT.md) — Offline data package & sync schemas
- [OFFLINE_INTEGRATION_HANDOFF.md](FULL_CODE/docs/OFFLINE_INTEGRATION_HANDOFF.md) — Offline client/server sync handoff
- [OFFLINE_TEST_REPORT.md](FULL_CODE/docs/OFFLINE_TEST_REPORT.md) & [STRETCH_GOALS_TEST_REPORT.md](FULL_CODE/docs/STRETCH_GOALS_TEST_REPORT.md) — Offline & sync verification notes
- [TELUGU_VOICE_BENCHMARK.md](FULL_CODE/docs/TELUGU_VOICE_BENCHMARK.md) — Vosk Telugu ASR baseline & review workflow
- UI Polish & Navigation Reports: [UI_POLISH_AND_BUGFIX_REPORT.md](FULL_CODE/docs/reports/UI_POLISH_AND_BUGFIX_REPORT.md), [NAVIGATION_AND_UI_REFINEMENT_REPORT.md](FULL_CODE/docs/reports/NAVIGATION_AND_UI_REFINEMENT_REPORT.md)

---

## 20. Limitations, Draft Status & Future Improvements

- **Clinician-assisting reference only**: Built solely for simplified synthetic protocols (`2026-10-26` fixed clock); **not** intended for live clinical diagnosis, prescribing, or unsupervised real-world medical care.
- **Unapproved draft clinical artifacts**: `FULL_CODE/rules_bundle.json` carries `"approval_status": "UNAPPROVED_DRAFT"`, `APPROVED_BY` / `APPROVED_ON` remain blank in `danger_rules.py` and `scope.py`, Pre-Visit Brief / Daily Quiz excerpts are marked **draft, pending clinician review**, and non-English quiz translations in `quiz_translations.csv` carry `ai_assisted_pending_review`.
- **Hospital number & device testing boundaries**: On-device physical benchmarks and low-RAM (`2–4 GB`) field validation remain important next steps alongside native-speaker review of Telugu/Hindi strings and protocol summaries.
- **Model footprint reduction**: Benchmarking `FULL_CODE/scripts/quantize_e5.py` int8 ONNX conversion (`model_int8.onnx`) to shrink the `933.4 MB` model footprint once zero recall/citation regression is verified.
