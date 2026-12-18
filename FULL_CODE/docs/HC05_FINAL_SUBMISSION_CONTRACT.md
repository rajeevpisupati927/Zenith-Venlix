# HC-05 Final Submission Contract

**Problem Statement:** `HC-05` — Frontline Health-Worker Companion for Low-Connectivity Areas (ZENITH '26)  
**Official URL:** `https://zenith-2k26.vercel.app/problem-statements/?id=HC-05`  
**Verification Date:** `2026-12-19`  
**Primary Evidence Sources:**
1. Live HC-05 problem statement bundle fetched from `https://zenith-2k26.vercel.app/assets/problemStatements-BjNuPU-V.js`
2. Official problem pack guide: [PACK_README.md](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/PACK_README.md)
3. Official scorer: [evaluate.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/evaluate.py)
4. Submission validator: [FULL_CODE/scripts/validate_submission.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/scripts/validate_submission.py)

---

## 1. Officially Required Files

### Root Level
- `README.md` — Team-authored setup, architecture, dataset/model placement, evaluation, and disclosure guide (Participant Coding Guidelines Rule 12; `PACK_README.md` §What to submit).
- `.gitignore` — Must exclude `data/`, `models/`, `.env`, `.venv/`, `venv/`, `node_modules/`, `dist/`, `*.sqlite*`, `*.db*`, `*.gguf`, `*.onnx`, and intermediate eval outputs (`submission_dev/`, `score.json`), while **NOT** excluding `submission/H5_answers.jsonl`, `submission/H5_visit_list.csv`, or `submission/H5_footprint.json` (`PACK_README.md` §What to submit).
- `.env.example` — Safe template with dummy/default environment variable values only (`PACK_README.md` / Rule 2).

### `submission/` Directory (All 3 Required)
1. `submission/H5_answers.jsonl` — UTF-8 (no BOM), 200 JSONL lines (one per test question in `data/questions_test.csv`), containing:
   - `question_id` (string)
   - `answer_text` (string; key facts scored in first 400 chars per `evaluate.py` `MAX_ANSWER_CHARS = 400`)
   - `cited_section_ids` (list of leaf section IDs `DOC-X.Y`, max `2` per `MAX_CITATIONS = 2`)
   - `escalate` (strict JSON boolean)
   - `refused` (strict JSON boolean)
   - `latency_ms` (CPU latency in ms, `0 <= latency_ms <= 1e7`)
2. `submission/H5_visit_list.csv` — UTF-8 (no BOM), columns `member_id,due_item,priority` (`priority` in `{1, 2, 3}`), exact VIS item codes, covering the full 500-household register on `2026-10-26`.
3. `submission/H5_footprint.json` — UTF-8 JSON with `model_names`, `model_size_mb`, `peak_ram_mb`, `median_latency_ms_cpu`, `offline` (`true`).

---

## 2. Officially Required Directories

Top-level layout (`PACK_README.md` §What to submit):
- `submission/` — Contains the 3 official deliverables above.
- `FULL_CODE/` — Contains **all** project source code: the code that generates `submission/` AND the demo application (backend API, AI pipeline, data engine, frontend React/Capacitor/Android app, scripts, tests, notebooks, and docs):
  - `FULL_CODE/ai/` — Offline RAG, deterministic danger escalation, scope refusal, normalizer, glossary, answer formatting.
  - `FULL_CODE/api/` — Canonical FastAPI service (`main.py`, `ai_routes.py`, `data_app.py`, `sync_store.py`, `multilingual.py`, etc.).
  - `FULL_CODE/data_engine/` — Household register loader, dirty-data cleaner, VIS parser, rules engine, visit list generator.
  - `FULL_CODE/frontend/` — React + TypeScript + Vite + Capacitor + Android native Java/C++ (`SwasthyaAi`, `OfflineVoice`, `OfflineOcr`, `EmergencyCall`, `GsmGateway`, `LocalSyncRelay`).
  - `FULL_CODE/scripts/` — CLI runners (`generate_submission.py`, `generate_visit_list.py`, `validate_submission.py`, `check_env.py`, etc.).
  - `FULL_CODE/tests/` — Automated Python test suite.
  - `FULL_CODE/notebooks/` — EDA & VIS profiling notebook (`01_eda_and_vis_profiling.ipynb`).
  - `FULL_CODE/docs/` — Architecture, API, integration, and audit/release documentation.

---

## 3. Optional / Supporting Files

- `LICENSE` — Optional at project root if applicable (`PACK_README.md`: "plus a `LICENSE` file if you have one").
- `PACK_README.md`, `evaluate.py`, `MODELS.md`, `download_models.py`, `baseline/` — Pack reference files at root (note: `PACK_README.md` notes replacing the pack's `README.md` with your own and keeping top-level clean; keeping `evaluate.py` / `download_models.py` / `PACK_README.md` or referencing them is helpful for reproducibility, provided `submission/` and `FULL_CODE/` are at root).
- `FULL_CODE/gateway/` & `FULL_CODE/api/voice_call_*.py` & `FULL_CODE/api/audio/villages/*.wav` — Active V2 / stretch-goal supporting code imported by `data_app.py` and `MainActivity.java` (must be included if imported by submitted code so imports and Android builds do not break).

---

## 4. Files Explicitly Prohibited or Unnecessary in Submission ZIP

Per `PACK_README.md` §What to submit and Coding Guidelines Rules 1–4:
- `data/` — Official hackathon datasets (excluded via `.gitignore`; README documents placement).
- `models/`, `*.gguf`, `*.onnx`, `vosk-model-small-*` — Downloaded model binaries (excluded via `.gitignore`; README documents download/placement).
- `.env` — Real environment/secret files (never committed; only `.env.example` with dummy values).
- `.venv/`, `venv/`, `node_modules/`, `dist/`, `build/`, `.gradle/`, `__pycache__/`, `.pytest_cache/`, `.vitest/` — Local environments, build outputs, and caches.
- `*.sqlite`, `*.sqlite3`, `*.db`, `*.db-wal`, `*.db-shm` — Local SQLite database files.
- `submission_dev/`, `submission_dev_rag/`, `score.json`, `debug_outputs/`, `scratch/` — Intermediate evaluation/debug outputs.
- Duplicate notebook path `notebooks/01_eda_and_vis_profiling.ipynb` — Removed in favor of `FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb`.
- Local `.git/` directory inside the final submission ZIP (or if zipping a clean clone, ensure no `.env`/secrets/caches).

---

## 5. Required ZIP Filename & Root Structure

- **Required ZIP Filename:** `teamID_H5.zip` (replace `teamID` with the registered team ID at upload if required by portal; generated locally as `teamID_H5.zip`).
- **Required ZIP Root Structure:**
```text
teamID_H5/                 (or root of ZIP; no extra accidental nested repo folder)
├── README.md
├── .gitignore
├── .env.example
├── LICENSE                (optional)
├── submission/
│   ├── H5_answers.jsonl
│   ├── H5_visit_list.csv
│   └── H5_footprint.json
└── FULL_CODE/
    ├── ai/
    ├── api/
    ├── data_engine/
    ├── frontend/
    ├── gateway/
    ├── index/
    ├── notebooks/
    ├── scripts/
    ├── tests/
    ├── docs/
    ├── config.py
    ├── requirements.txt
    └── ...
```

---

## 6. Required Validation & Evaluation Commands

1. **Development Evaluation (Official Scorer):**
   ```powershell
   python evaluate.py --submission submission_dev --truth data/dev_truth.jsonl
   ```
2. **Submission Schema & Coverage Validation:**
   ```powershell
   # From FULL_CODE/
   python -m scripts.validate_submission --split test
   ```
3. **Backend Test Suite:**
   ```powershell
   # From FULL_CODE/
   python -m pytest tests/ -q
   ```
4. **Frontend TypeCheck, Tests & Build:**
   ```powershell
   # From FULL_CODE/frontend/
   npx tsc --noEmit
   npx vitest run
   npm run build
   ```
