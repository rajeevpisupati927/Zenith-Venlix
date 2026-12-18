# Team Integration & Handoff Guide (HC-05 · Swasthya Saathi)

## 1. Module Ownership Matrix

| Team Member | Owns | Must NOT Touch |
|---|---|---|
| **Vidwan (Backend & Data)** | `FULL_CODE/data_engine/*`, `FULL_CODE/api/visit_routes.py`, `FULL_CODE/api/data_app.py`, `FULL_CODE/scripts/generate_visit_list.py`, `submission/H5_visit_list.csv`, `FULL_CODE/docs/*` | Akhil's AI/RAG/escalation/refusal logic, `H5_answers.jsonl`, `H5_footprint.json`, Rajeev's frontend, Prototype Guidelines Point 4 |
| **Akhil (AI / ML)** | `ai/*`, `api/main.py` (`/v1/ask`, `/v1/sections/{id}`, `/v1/health`), `submission/H5_answers.jsonl`, `submission/H5_footprint.json` | VIS rule calculations in `data_engine/` |
| **Rajeev (Frontend / Mobile)** | Android/web UI, red escalation alert & refusal cards, ASHA visit-list screens | VIS rules & backend data engine |

---

## 2. Handoff to Akhil (AI / ML)

- **What Vidwan provides:**
  1. Validated `submission/H5_visit_list.csv` (`346` rows, `visit_list_score = 1.0000` on dev truth) ready to sit beside Akhil's `submission/H5_answers.jsonl` and `submission/H5_footprint.json`.
  2. Clean FastAPI router (`api.visit_routes.router`, prefix `/v1/data`) that can be mounted directly via `app.include_router(visit_router)` in `api/main.py` with zero route collisions.
  3. Cleaned member lookup (`VisitDataService.get_member(member_id)`) if the AI chat assistant ever needs member context.
- **Pending decisions needed from Akhil:**
  1. Confirm whether `POST /v1/ask` stays purely question-text based or wants an optional `member_id` context lookup from `VisitDataService.get_member()`.
  2. Confirm whether both routers will be mounted in one FastAPI server (`api/main.py` on port `8000`) or run as two separate local ports (`8000` for AI, `8001` for Data).
  3. Supply real `submission/H5_answers.jsonl` and `submission/H5_footprint.json` before running the final full-team `evaluate.py` check.

---

## 3. Handoff to Rajeev (Frontend / Mobile)

- **What Vidwan provides:**
  1. Proposed `/v1/data/*` REST endpoints documented in [API_CONTRACT.md](API_CONTRACT.md):
     - `GET /v1/data/health`
     - `GET /v1/data/ashas`
     - `GET /v1/data/visit-list?asha_id=...`
     - `GET /v1/data/households` & `GET /v1/data/households/{household_id}`
     - `GET /v1/data/members/{member_id}`
  2. `VisitItemOut` fields including `priority` (`1` high-risk, `2` routine, `3` upcoming), `status` (`overdue` / `due_today` / `due_this_week`), `due_date` (`YYYY-MM-DD` or `null`), `is_high_risk`, `house_no`, `village`, and `source_section`.
- **Pending decisions needed from Rajeev:**
  1. Confirm the JSON field names and response shapes in [API_CONTRACT.md](API_CONTRACT.md) (especially whether `visit-list` needs extra UI fields or pagination).
  2. Confirm offline consumption mode for the mobile app (Route A/B/C: calling live FastAPI over localhost/LAN hub vs. consuming a pre-generated JSON bundle on device).
  3. Confirm CORS origin(s) (`ALLOWED_ORIGINS` env var; defaults to `http://localhost:3000,http://127.0.0.1:3000`).
  4. Test and verify frontend integration end-to-end before marking endpoints as integrated.
