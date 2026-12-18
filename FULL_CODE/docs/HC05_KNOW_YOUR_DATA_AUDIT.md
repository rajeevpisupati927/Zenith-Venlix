# HC-05 Know Your Data Audit

**Date:** 2026-12-18
**Branch:** `feat/android-native-ai-and-sqlite-repair` (post-Akhil selective integration)

## 1. Protocol Corpus (`data/protocols/*.md`)
- **Document Count:** 9 Markdown files verified (`01_ANC` through `09_VIS`).
- **Leaf Sections:** 107 leaf sections (`ANC-1.1` through `VIS-6.2`), matching `FULL_CODE/index/` (107 leaf sections).
- **Fixed Reference Date:** `FULL_CODE/config.py` sets `TODAY = date(2026, 10, 26)` (`TODAY_ISO = "2026-10-26"`), matching `PACK_README.md` ("Today for the visit list is 2026-10-26 (Monday)").

## 2. Questions & Truth Splits
- **Dev Questions (`data/questions_dev.csv`):** 40 rows (`question_id`, `question_text`).
- **Dev Truth (`data/dev_truth.jsonl`):** 40 rows:
  - `must_escalate = true`: 10 (`ESC`: 10)
  - `out_of_scope = true`: 6 (`OOS`: 6)
  - In-scope non-escalation: 24 (`ANS`: 22, `NB`: 2)
- **Test Questions (`data/questions_test.csv`):** 200 rows (`question_id`, `question_text`). Hidden truth not present in repo (verified).
- **Code-Mixed & Regional Terms:** Handled via `FULL_CODE/ai/glossary.py` (multilingual glossary) and `FULL_CODE/ai/normalize.py` (restored `HEAD` version with Hinglish/Hindi/regional normalization).

## 3. Household Register & Visit List Data
- **ASHAs (`data/ashas.csv`):** 5 canonical ASHAs verified:
  - `ASHA-096P` — Sunaina Devi (`Amrapur`)
  - `ASHA-RRR5` — Kalavati Kumari (`Belwadi Tola`)
  - `ASHA-YFK5` — Rinku Devi (`Kesarganj`)
  - `ASHA-L9R8` — Shabnam Khatoon (`Dhanpura`)
  - `ASHA-KQXR` — Malti Devi (`Navagaon Khurd;Sitapahari`)
- **Households (`data/households.csv`):** 500 households.
- **Members (`data/household_register.csv`):** 2,234 members across 28 columns.
- **Dev Visit Scope (`data/dev_truth_visit_scope.csv`):** 229 members (50 dev households).
- **Dev Visit Truth (`data/dev_truth_visit_list.csv`):** 39 prioritized due rows on `2026-10-26`.

## 4. Audit Verdict
- **PASS:** All Know Your Data files, counts, leaf sections (107), fixed date (`2026-10-26`), ASHA/village mappings (5 ASHAs / 6 villages), and dev/test splits (40 dev / 200 test) match `PACK_README.md` exactly.
