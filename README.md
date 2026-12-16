# HC-05 · Swasthya Saathi (Backend & Data Engineering Module)

Offline, deterministic Backend & Data Engineering layer for **Chandrapuri Block** (ZENITH '26 · HC-05). Converts the synthetic household register into the prioritized daily ASHA visit list for the fixed reference date **`2026-10-26`** and exposes a clean FastAPI data service under `/v1/data/*`.

> **Scope & Safety Notice**
> - All datasets in `data/` are synthetic hackathon data (`data/` is git-ignored; never add real patient data).
> - Clinician-assisting workflow only — not for clinical use and never replaces ANM/MO judgement.
> - Original hackathon pack instructions are preserved in [PACK_README.md](PACK_README.md).

---

## Project Structure

```text
Zenith-Venlix/
├── .gitignore                        # Ignores data/, models/, debug_outputs/, submission_dev/ (keeps submission/*.csv)
├── PACK_README.md                    # Original hackathon problem pack README (preserved)
├── README.md                         # This file (setup, commands, structure)
├── evaluate.py                       # Official hackathon scorer
├── MODELS.md / download_models.py    # Model catalog/downloader (Akhil's AI module)
├── baseline/                         # Reference baseline starter
├── sample_submission/                # Format examples
├── data/                             # Synthetic pack CSVs & protocols (git-ignored)
├── submission/
│   └── H5_visit_list.csv             # Vidwan's scored submission CSV (member_id,due_item,priority)
├── docs/
│   ├── DATA_PIPELINE.md              # Phases 1–5 data engineering architecture
│   ├── API_CONTRACT.md               # Locked CSV contract + proposed /v1/data/* API contract
│   └── INTEGRATION_HANDOFF.md        # Ownership boundaries & pending Akhil/Rajeev decisions
├── notebooks/
│   └── 01_eda_and_vis_profiling.ipynb # Optional EDA & mismatch inspection notebook
└── FULL_CODE/
    ├── requirements.txt
    ├── config.py                     # Fixed TODAY = 2026-10-26 & canonical paths
    ├── data_engine/
    │   ├── loader.py                 # CSV loading & ';'/CODE:YYYY-MM-DD parsing
    │   ├── cleaner.py                # Vaccine normalization, earliest-date dedup, BP '0/0' cleaning, audit
    │   ├── mapping.py                # Member <-> household <-> ASHA <-> village validation
    │   ├── vis_parser.py             # Machine-readable parser for 09_VIS_daily_visit_list_rules.md
    │   ├── rules.py                  # Complete VIS rule engine, status, high-risk, priority 1-3
    │   ├── visit_list.py             # Pipeline orchestrator, CSV validator, dev-truth comparison
    │   └── service.py                # Read-only VisitDataService query layer
    ├── api/
    │   ├── visit_routes.py           # FastAPI APIRouter (/v1/data/*)
    │   └── data_app.py               # Standalone FastAPI app (127.0.0.1:8001)
    ├── scripts/
    │   ├── profile_data.py           # Phase 1 profiling CLI
    │   ├── audit_cleaning.py         # Phase 2 cleaning & mapping audit CLI
    │   ├── parse_vis_rules.py        # Phase 3 VIS table parser CLI
    │   ├── run_phase4_engine.py      # Phase 4 intermediate engine & dev-truth check
    │   ├── validate_phase5.py        # Phase 5 determinism, edge-case & isolated evaluator check
    │   └── generate_visit_list.py    # Phase 6 production generator -> submission/H5_visit_list.csv
    └── tests/                        # pytest test suites (Phases 1–6)
```

---

## Setup (Windows PowerShell)

1. Ensure **Python 3.11** (or `>= 3.9`) is active and `data/` contains the synthetic pack files (`ashas.csv`, `households.csv`, `household_register.csv`, `dev_truth*.csv/jsonl`, `protocols/*.md`).
2. Install backend dependencies:

```powershell
python -m pip install -r FULL_CODE\requirements.txt
```

---

## Key Commands (Run from `FULL_CODE\` in Windows PowerShell)

```powershell
Set-Location FULL_CODE

# 1. Run the complete pytest test suite (Phases 1-6)
python -m pytest -v

# 2. Generate & validate production submission/H5_visit_list.csv
python -m scripts.generate_visit_list

# 3. Run Phase 5 determinism, dev-truth comparison, and isolated evaluator check
python -m scripts.validate_phase5

# 4. Inspect individual pipeline stages (optional)
python -m scripts.profile_data
python -m scripts.audit_cleaning
python -m scripts.parse_vis_rules

# 5. Start the standalone Backend Data API (localhost only)
python -m uvicorn api.data_app:app --host 127.0.0.1 --port 8001
```

Interactive OpenAPI docs when the server is running: `http://127.0.0.1:8001/docs`.

---

## Official Evaluator (Isolated Data-Module Check)

`evaluate.py` requires `H5_answers.jsonl` alongside `H5_visit_list.csv`. Running `python -m scripts.validate_phase5` evaluates `H5_visit_list.csv` against `data/dev_truth.jsonl` inside `submission_dev/` using `sample_submission/H5_answers.jsonl` strictly as an isolated placeholder for Akhil's QA file:

```powershell
Set-Location ..
python evaluate.py --submission submission_dev --truth data/dev_truth.jsonl --out debug_outputs/phase6_eval_score.json
```

Only `visit_list_f1`, `visit_priority_accuracy`, and `visit_list_score` (`1.0000`) reflect Vidwan's Backend & Data Engineering module; full project submission requires merging Akhil's real `H5_answers.jsonl` and `H5_footprint.json`.
