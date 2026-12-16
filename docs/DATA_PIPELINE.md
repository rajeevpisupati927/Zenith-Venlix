# Data Pipeline Architecture (`FULL_CODE/data_engine/`)

The Backend & Data Engineering pipeline is strictly deterministic, offline, anchored to **`TODAY = 2026-10-26`** ([config.py](../FULL_CODE/config.py)), and reads all rules from [09_VIS_daily_visit_list_rules.md](../data/protocols/09_VIS_daily_visit_list_rules.md) without inventing missing clinical values.

---

## 1. Loading & Parsing ([loader.py](../FULL_CODE/data_engine/loader.py))
- Loads `ashas.csv` (5 rows), `households.csv` (500 rows), and `household_register.csv` (2,234 rows) using `dtype=str, keep_default_na=False, encoding="utf-8-sig"` so blank cells remain `""` rather than `NaN`.
- Parses `;`-separated fields (`anc_visit_dates`, `hbnc_visits_done`, `villages`) via `parse_semicolon_list()`.
- Parses `CODE:YYYY-MM-DD` dated tokens (`child_vaccines`, `td_doses`) into `DatedCodeEntry(raw_code, date_str, raw_token)` via `parse_dated_code_list()`.

## 2. Cleaning & Normalization ([cleaner.py](../FULL_CODE/data_engine/cleaner.py))
Preserves all original CSV columns intact alongside `*_clean` / `*_parsed` columns and logs every change in `CleaningAuditReport`:
- **Vaccine codes (`VIS-1.4`):** Maps 96 raw spelling variants to the 23 canonical `VIS-3.1` vaccine codes via case/space/hyphen folding (`alnum_key`). Unrecognized codes are preserved and flagged under `unknown_code`—never guessed.
- **Duplicate vaccines (`VIS-1.4`):** Collapses duplicate canonical vaccine entries per member keeping the **earliest valid ISO date** (6 rows collapsed in the dataset).
- **Blood pressure (`VIS-1.4`):** Strips whitespace around `/` (`"123 / 69"` → `(123, 69)`), clears `"0/0"` placeholders to `None` while preserving `last_bp_check_date`, and flags inverted/malformed strings.
- **Missing values:** Blank dates and readings remain `None`. Critical structural errors (missing/duplicate `member_id`, missing/invalid `dob`) are explicitly recorded in `audit.rejected_records` rather than silently dropped (0 rejected in the supplied dataset).

## 3. Household & ASHA Mapping Validation ([mapping.py](../FULL_CODE/data_engine/mapping.py))
`validate_mappings()` verifies 100% referential integrity across all 3 tables (0 issues):
- Every member's `household_id`, `village`, and `asha_id` match `households.csv`.
- Every household's `members_count` and `head_member_id` / `head_name` match `household_register.csv`.
- Every household/member `village` is covered by its `asha_id`'s `;`-separated `villages` list in `ashas.csv` (including `ASHA-KQXR` covering both `Navagaon Khurd` and `Sitapahari`).

## 4. Machine-Readable VIS Parser ([vis_parser.py](../FULL_CODE/data_engine/vis_parser.py))
`parse_vis_protocol()` extracts and validates all 14 VIS leaf sections (`VIS-1.1`..`VIS-6.2`), 5 Markdown tables (`VIS-1.3` counting conventions, `VIS-2.1` ANC windows, `VIS-3.1` 23 vaccines, `VIS-4.1` HBNC schedules, `VIS-5.1` high-risk thresholds), declarative rules (`VIS-2.2`, `VIS-2.3`, `VIS-5.2`, `VIS-5.3`, `VIS-6.1`, `VIS-6.2`), and `## Sources`. Raises `VISParseError` on missing sections, duplicate IDs, invalid dates, dangling `previous_dose` links, or unsupported values.

## 5. VIS Rule Engine & Priority Assignment ([rules.py](../FULL_CODE/data_engine/rules.py))
Evaluates each member on `TODAY = 2026-10-26`:
- **High-risk (`VIS-5.1`):** Pregnant Hb < 7 g/dL or ANC BP ≥ 140/90; newborn age ≤ 42 days; child 184–1824 days with MUAC < 11.5 cm or bilateral pitting oedema `Y`; NCD patient with BP ≥ 140/90.
- **Categories evaluated:** `VIS-2.1` (`ANC-1..4`), `VIS-2.2` (`Td-1`, `Td-2`, `Td-BST`), `VIS-2.3` (`HRP-followup`), `VIS-3.1` (23 childhood vaccines), `VIS-4.1` (`HBNC-D<day>`, max 1 per newborn), `VIS-5.2` (`MUAC-check`), `VIS-5.3` (`BP-followup`, `Sugar-followup`).
- **Status & Priority (`VIS-1.2`, `VIS-6.1`):** `priority = 1` for high-risk `overdue`/`due_today` items; `priority = 2` for routine `overdue`/`due_today` items; `priority = 3` for `due_this_week` (`2026-10-27`..`2026-11-01`). Every `VisitItem` retains `rule_id` and `source_section` for debugging.

## 6. CSV Generation & Validation ([visit_list.py](../FULL_CODE/data_engine/visit_list.py), [generate_visit_list.py](../FULL_CODE/scripts/generate_visit_list.py))
Stages the full-register 3-column output (`member_id,due_item,priority`), verifies `dev_truth_visit_list.csv` (`39/39` exact match on `229` scope members), runs `validate_visit_csv_format()` + `evaluate.load_visit_list()`, and publishes `submission/H5_visit_list.csv` (346 rows across 260 unique members) without touching other submission files.
