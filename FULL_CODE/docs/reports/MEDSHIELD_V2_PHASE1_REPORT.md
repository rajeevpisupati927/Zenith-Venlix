# MEDSHIELD V2 — PHASE 1 IMPLEMENTATION REPORT
## Explainable Visit Prioritization + Follow-up Data Foundation

**Date:** 2026-12-17  
**Branch:** `feat/android-native-ai-and-sqlite-repair`  
**Owner Scope:** Vidwan — Backend & Data Engineering *(Zero UI page redesigns; zero edits to Akhil's `ai/*` RAG/danger/scope code; zero edits to clinical approval metadata)*

---

## 1. Migration v5 & Schema Additions

Updated `FULL_CODE/frontend/src/storage/schema.ts` (`CURRENT_SCHEMA_VERSION = 5`) and `FULL_CODE/frontend/src/storage/sqliteDriver.ts`:

### 1.1 Additive Tables (`followup_task`, `care_event`)
- **`followup_task`**
  - Columns: `task_id` (PK), `household_id` (FK -> `household`), `member_id`, `asha_id` (FK -> `asha`), `source_record_id`, `title`, `due_date`, `status CHECK IN ('PENDING','OVERDUE','RESCHEDULED','COMPLETED')`, `reason`, `created_at`, `updated_at`, `completed_at`, `rescheduled_date`, `reschedule_reason`, `actor_id`, `version`.
  - Indexes: `idx_followup_task_asha_status(asha_id, status, due_date)`, `idx_followup_task_hh(household_id, member_id)`.
- **`care_event`**
  - Columns: `event_id` (PK), `household_id` (FK -> `household`), `member_id`, `event_type`, `event_payload`, `occurred_at`, `created_at`, `actor_id`, `source_reference`, `sync_status CHECK IN ('local_only','pending_sync','synced','failed','conflict')`.
  - Indexes: `idx_care_event_hh(household_id, occurred_at)`, `idx_care_event_member(member_id, occurred_at)`.

### 1.2 Additive Columns on Existing Tables
- `visit.rule_version` (`TEXT`)
- `visit.explanation_json` (`TEXT`)
- `member.data_quality_flags_json` (`TEXT`)

### 1.3 Targeted `sync_queue` CHECK Constraint Expansion
- Inside `runMigrations()` transaction (`version === 5`), `expandSyncQueueCheckIfNeeded(db)` inspects `sqlite_master` `sql` for `sync_queue`.
- Only when `followup_task_upsert` / `care_event_record` are absent (i.e., migrating from v3/v4), it atomically creates `sync_queue_v5` with:
  `CHECK (operation_type IN ('visit_completion', 'alert_status_update', 'followup_note', 'followup_task_upsert', 'care_event_record'))`,
  copies all existing rows, asserts exact pre/post row-count equality, swaps tables, and recreates indexes. On any failure, the transaction rolls back completely. Subsequent reopens skip cleanly with no rebuild.

---

## 2. New Data Contracts (`domain.ts` & FastAPI Pydantic)

- **`VisitExplanation`:**
  - `priority_category`: `'P1_URGENT_HIGH_RISK' | 'P2_OVERDUE_OR_DUE_TODAY' | 'P3_UPCOMING_THIS_WEEK'`
  - `rule_id`, `rule_version` (`'VIS-1.0'`), `rule_approval_status` (`'UNAPPROVED_DRAFT'`), `requires_human_review` (`true`)
  - `human_readable_explanation`
  - `triggering_facts`: `Array<{ field, label, value, source_column }>`
  - `source_record_ids`: `{ member_id, household_id, asha_id, visit_key }`
  - `protocol_section_ids`: `string[]`
  - `evaluation_timestamp`: ISO-8601 string
- **`DataQualityFlag`:**
  - `flag_type`: `'MISSING_REQUIRED_DATE' | 'INVALID_DATE' | 'MISSING_REFERENCE' | 'CONFLICTING_RECORD' | 'DUPLICATE_OPERATIONAL_RECORD' | 'UNVERIFIED_VALUE'`
  - `field`, `severity` (`'warning' | 'info'`), `message`, `raw_value`, `source_record_id`, `clinical_danger_override: false`
- **`FollowupTaskOut`**, **`CareEventOut`**, **`TimelineEntryOut`**
- **`SyncOperationType`:** expanded to include `'followup_task_upsert'` and `'care_event_record'`.

---

## 3. Prioritization Explanations & Data-Quality Flags

Implemented identically in Python ([prioritization_explain.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/data_engine/prioritization_explain.py)) and TypeScript ([prioritizationExplain.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/data_engine/prioritizationExplain.ts)), wired into [service.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/data_engine/service.py) and [dataPackageImporter.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/dataPackageImporter.ts):

- **Preservation Guarantee:** Does not change `priority` (`1/2/3`), `status`, `due_date`, `is_high_risk`, or VIS dev-truth output. Preserves `UNAPPROVED_DRAFT` approval metadata verbatim.
- **Data-Quality Separation:** Missing DOB, invalid dates, conflicting sex/pregnancy, `lmp_date > edd`, inverted BP (`systolic <= diastolic`), missing required ANC/NCD dates, duplicate dose tokens, and unverified/unknown codes are surfaced in `data_quality_flags` without modifying clinical danger rules or fabricating default values.

---

## 4. Follow-up Task & Timeline Engine

Implemented in [offlineDataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/offlineDataService.ts) (device local date `YYYY-MM-DD`) and mirrored on server in [sync_store.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/sync_store.py) + [visit_routes.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/visit_routes.py):

- **Allowed Transitions:**
  - `PENDING -> COMPLETED | OVERDUE | RESCHEDULED`
  - `OVERDUE -> RESCHEDULED | COMPLETED`
  - `RESCHEDULED -> OVERDUE | COMPLETED | RESCHEDULED`
  - `COMPLETED -> *` rejected explicitly; historical records never deleted.
- **Duplicate Guard:** Rejects creating a second active task (`PENDING`/`OVERDUE`/`RESCHEDULED`) for the same `(household_id, source_record_id)`.
- **Audit Events & Timeline:** Every task transition, visit completion, alert status update, and follow-up note appends an immutable `care_event` transactionally. `getHouseholdTimeline()` and `getMemberTimeline()` combine register milestones + `care_event` records in reverse chronological order.

---

## 5. Offline Synchronization & FastAPI Endpoints

- **Client (`offlineDataService.ts` + `syncEngine.ts`):** Task mutations and standalone care events enqueue into `sync_queue`; `syncEngine` updates matching `care_event.sync_status` (`synced` / `conflict` / `failed`) strictly upon confirmed server receipts. Existing V1 operations (`visit_completion`, `alert_status_update`, `followup_note`) continue emitting 1 queue operation each.
- **Server (`sync_store.py` + `visit_routes.py`):**
  - Expanded `POST /v1/data/sync` & `ServerSyncStore` to validate/apply `followup_task_upsert` (version/timestamp/status-transition conflict detection) and `care_event_record` (idempotent by `event_id`).
  - Added Bearer-authenticated endpoints:
    - `GET /v1/data/followup-tasks`
    - `POST /v1/data/followup-tasks`
    - `POST /v1/data/followup-tasks/{task_id}/reschedule`
    - `POST /v1/data/followup-tasks/{task_id}/complete`
    - `GET /v1/data/households/{household_id}/timeline`
    - `GET /v1/data/members/{member_id}/timeline`

---

## 6. Automated Verification Results

- `tsc --noEmit`: **PASS** (exit `0`)
- `vitest run`: **8 passed (8)** test files, **32 passed (32)** tests:
  - `sqliteMigrations.test.ts`: **7/7** pass (fresh v5, v1->v5, v2->v5, v3/reopen idempotency, interrupted repair, v4->v5 populated upgrade + rollback protection)
  - `v2Phase1PrioritizationAndFollowup.test.ts`: **3/3** pass
  - `visParity.test.ts`: **2/2** pass (`39/39` dev truth, `346/346` parity)
  - `offlineSqliteAndAuth.test.ts`, `stretchSyncAndVoice.test.ts`, `adaptersAndRoles.test.ts`, `operationalDate.test.ts`, `formattedProtocolText.test.ts`: all pass
- `python -m pytest tests -q`: **322 passed in 38.39s** (`0` failures; includes new `tests/test_v2_phase1_explain_and_followup.py`)
- `python -m scripts.danger_dev_check`: **PASS** (`recall 10/10`, `false escalations 0/30 (0%)`, `Dev gate OK`)
- `python -m scripts.validate_phase5`: **PASS** (`39/39` dev truth exact match, `346` full register rows, `visit_list_score: 1.0`)

---

## 7. Remaining Limitations & Dependencies for Phase 2+

1. **Frontend UI Integration (Rajeev's Ownership — Out of Scope in Phase 1):** Explainability drawers, data-quality warning badges, follow-up task UI controls, and timeline views are not wired into React TSX screens yet.
2. **Physical Android Device Testing:** SQLite v4 -> v5 real-device upgrade, LAN sync of V2 ops, and Android runtime benchmarks remain pending physical device connection over ADB.
3. **Clinical Sign-off:** `rules_bundle.json` (`UNAPPROVED_DRAFT`), `ai/danger_rules.py`, and `ai/scope.py` retain blank approval fields pending human reviewer authorization.
