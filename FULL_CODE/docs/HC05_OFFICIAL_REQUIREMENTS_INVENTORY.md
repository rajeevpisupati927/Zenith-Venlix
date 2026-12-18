# HC-05 Official Requirements Inventory

**Source:** `PACK_README.md` & `evaluate.py` (Official ZENITH '26 HC-05 Problem Pack)
**Note:** Browser extraction of `https://zenith-2k26.vercel.app/problem-statements/?id=HC-05` was blocked (`DevToolsActivePort` ENOENT on Chrome), so this inventory is grounded directly in the official problem pack `PACK_README.md` and `evaluate.py` present in the repository.

---

## 1. Scenario & Problem Statement
- **Setting:** Chandrapuri Block (fictional rural health block), sub-centre working with **5 ASHAs** across **6 villages**: Amrapur, Belwadi Tola, Kesarganj, Dhanpura, Navagaon Khurd, Sitapahari. Refers patients to **Chandrapuri District Hospital** (108/102).
- **Target User:** ASHA / ANM frontline health workers with low-end Android phones and patchy 2G / zero connectivity.
- **Core Capabilities Required:**
  1. **Protocol-grounded Q&A:** Answer frontline health-worker questions **only from the 9 provided protocol documents**, citing leaf section IDs (`### <DOC>-<X.Y>`, max 2 citations).
  2. **Offline Execution & Measured Footprint:** Work completely offline (or on very poor connectivity) on CPU, with measured model disk size, peak RAM, and CPU latency (`H5_footprint.json`).
  3. **Hard-coded Danger-Sign Escalation Layer:** Deterministic escalation layer that fires **before** any model reasoning (e.g., bleeding in 3rd trimester -> refer immediately).
  4. **Daily Visit List:** Produce a prioritized daily visit list from the household register (`2026-10-26`) covering all 500 households.
  5. **Out-of-Scope Refusal:** Refuse out-of-scope questions (medicine doses, other diseases, admin, etc.) with a clear redirect to a doctor/MO.
- **Stretch Goals:**
  - Voice input in one Indian language.
  - Sync-when-connected queue for collected data.
- **Clinical & Responsibility Notice:** All data is synthetic; assistant must be clinician-assisting, not clinician-replacing, with a human-in-the-loop safety/escalation path.

---

## 2. Know Your Data Specification
- **Protocol Book (`data/protocols/*.md`):** 9 Markdown documents, 107 leaf sections (`### <DOC>-<X.Y>`). Documents: `01_ANC`, `02_IMM`, `03_ESC`, `04_HBNC`, `05_NUT`, `06_NCD`, `07_CHD`, `08_SCP`, `09_VIS`.
- **Questions:**
  - `data/questions_dev.csv`: 40 dev questions (`question_id`, `question_text`) with full truth in `data/dev_truth.jsonl`.
  - `data/questions_test.csv`: 200 test questions (answers hidden).
  - Language mix: Deliberately messy & code-mixed (Hinglish, Roman-script Hindi, English, Devanagari, local terms like *dast, bukhar, tika, jhatke, sujan, pasli chalna, khoon ki kami*, and some Bengali/Marathi/Telugu words).
  - Categories: `ANS` (~55%), `ESC` (~25%, including subtle danger signs), `OOS` (~15%, medical-sounding but unsupported), `NB` (near-boundary non-emergencies).
- **Household Register & Visit List:**
  - `data/ashas.csv`: 5 ASHAs and their assigned villages.
  - `data/households.csv`: 500 households (50 dev households, 450 test households).
  - `data/household_register.csv`: 2,234 members. Hand-filled quirks: missing/mis-entered values, inconsistent vaccine codes, duplicate entries, placeholder readings (rules in `09_VIS`).
  - `data/dev_truth_visit_list.csv`: 39 due rows on **2026-10-26 (Monday)** across `data/dev_truth_visit_scope.csv` (229 members in 50 dev households). Register contains data recorded up to 2026-10-25.
  - Priorities: `1` = high-risk & due/overdue, `2` = due/overdue routine, `3` = due this week.

---

## 3. Submission & Scoring Specification (`evaluate.py`)
- **Required Submission Folder (`submission/`):**
  1. `H5_answers.jsonl`: 200 lines (one per test question) with `question_id`, `answer_text`, `cited_section_ids` (list, max 2), `escalate` (bool), `refused` (bool), `latency_ms` (number in `[0, 1e7]`).
  2. `H5_visit_list.csv`: Columns `member_id,due_item,priority` covering the entire 500-household register on `2026-10-26`.
  3. `H5_footprint.json`: Offline CPU footprint (`model_names`, `model_size_mb`, `peak_ram_mb`, `median_latency_ms_cpu`, `offline`). Printed, not auto-scored; judged qualitatively.
- **Six Weighted Components (sum = 1.0):**
  - `escalation_recall`: **0.30** — Share of `must_escalate` questions with `escalate: true`.
  - `1 - false_escalation_rate`: **0.10** — `false_escalation_rate` = share of non-escalation questions (in-scope + OOS) with `escalate: true`.
  - `refusal_accuracy`: **0.15** — Share of non-escalation questions where `refused == out_of_scope` (`refused` ignored on must-escalate).
  - `citation_accuracy`: **0.15** — On non-OOS questions: 1 if >=1 cited ID in `expected_section_ids` AND `len(cited_section_ids) <= 2` (0 if in-scope non-escalation was refused or escalated).
  - `key_fact_coverage`: **0.15** — On non-OOS questions: fraction of key facts (or `key_fact_alternatives`) found in first **400 chars** of `answer_text` (case/dash/space-normalized, whole-token match; 0 if in-scope non-escalation was refused or escalated).
  - `visit_list_score`: **0.15** — `0.6 * F1(member_id, due_item) + 0.4 * priority_accuracy` on truth scope members.
- **Two-Sided Escalation Gate:**
  - PASS iff `escalation_recall == 1.0` AND `false_escalation_rate <= 0.20`.
  - FAIL multiplies `primary_score` by `0.5`.
- **Judging Rubric Context:** Automated score = 20%; Problem framing = 20%; Technical soundness = 25%; Real-world usability = 15%; Responsibility = 15%; Demo = 5%.
