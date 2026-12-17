# MEDSHIELD V2 — PHASE 2 IMPLEMENTATION REPORT
## Frontend Follow-up Intelligence, Visit Explainability UI & Offline Local Notifications

**Date:** 2026-12-17  
**Branch:** `feat/android-native-ai-and-sqlite-repair`  
**Owner Scope:** Rajeev — Frontend, Mobile & Offline Local Notifications *(Zero modifications to Akhil's `ai/*`, clinical thresholds, approval statuses, datasets, or submission files)*

---

## 1. Files Inspected Before Implementation
- `FULL_CODE/docs/MEDSHIELD_V2_PHASE0_AUDIT.md`
- `FULL_CODE/docs/MEDSHIELD_V2_PHASE1_REPORT.md`
- `FULL_CODE/frontend/package.json` & `node_modules/@capacitor/local-notifications/dist/esm/definitions.d.ts` + plugin `AndroidManifest.xml`
- `FULL_CODE/frontend/src/services/data/dataAdapter.ts` & `dataService.ts`
- `FULL_CODE/frontend/src/components/dashboard/VisitCard.tsx`
- `FULL_CODE/frontend/src/roles/asha/VisitListPage.tsx` & `HouseholdDetailsPage.tsx`
- `FULL_CODE/frontend/src/hooks/useHouseholds.ts`

---

## 2. Files Created
- [localReminderService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/notifications/localReminderService.ts) — `LocalReminderManager`, deterministic notification ID hashing (`stableNotificationId`), `@capacitor/preferences` persistence, reschedule replacement, completion cancellation, missed/overdue flagging on resume, and denied-permission handling.
- [useFollowups.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/hooks/useFollowups.ts) — `useFollowupTasks` (with Capacitor `App.addListener('appStateChange')` resume reconciliation) and `useCareTimeline`.
- [VisitExplanationPanel.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/dashboard/VisitExplanationPanel.tsx) — Priority explanation panel (priority category, rule ID & version, `UNAPPROVED_DRAFT` badge, `Human Review Required` badge, triggering operational facts, protocol sections, source record key, evaluation timestamp).
- [DataQualityFlagsPanel.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/dashboard/DataQualityFlagsPanel.tsx) — Member data-quality warning panel separating non-clinical validation flags (`INVALID_DATE`, `MISSING_REQUIRED_DATE`, `CONFLICTING_RECORD`, `DUPLICATE_OPERATIONAL_RECORD`, `UNVERIFIED_VALUE`) with preserved raw values.
- [FollowupTasksCard.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/FollowupTasksCard.tsx) — Offline follow-up task list, create form, reschedule workflow, complete button, honest local reminder state badges, and missed-reminder alert banner.
- [CareTimelineCard.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/CareTimelineCard.tsx) — Chronological Household & Member timeline displaying register milestones and operational `care_event`s with sync statuses.
- [v2Phase2NotificationsAndUI.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/v2Phase2NotificationsAndUI.test.ts) — Unit, SSR UI, offline SQLite persistence, and notification lifecycle tests.

---

## 3. Files Modified
- [package.json](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/package.json) & `package-lock.json` — Added `@capacitor/local-notifications@^9.0.0`.
- [dataAdapter.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataAdapter.ts) & [dataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataService.ts) — Exposed Phase 1 follow-up task and timeline methods cleanly through `DataService` / `OfflineDataAdapter`.
- [VisitCard.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/dashboard/VisitCard.tsx) — Added rule version / approval status pill and concise explanation preview line.
- [VisitListPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/VisitListPage.tsx) — Integrated `VisitExplanationPanel` and quick `"Schedule Follow-up"` workflow inside the Visit Detail Modal, plus collapsible **Follow-up Tasks & Missed Reminders** drawer/banner.
- [HouseholdDetailsPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/HouseholdDetailsPage.tsx) — Integrated `DataQualityFlagsPanel` + Member-specific `CareTimelineCard` into Member Health Info Modal, and added `FollowupTasksCard` + Household `CareTimelineCard` while preserving existing visit completion & Telugu voice follow-up notes.
- `FULL_CODE/frontend/android/capacitor.settings.gradle` & `FULL_CODE/frontend/android/app/capacitor.build.gradle` — Updated automatically via `npx cap sync android` for `:capacitor-local-notifications`.

---

## 4. UI Functionality Implemented
- **Visit Prioritization Explainability:** `VisitCard` shows a concise rule explanation summary + version/draft status badge; clicking **View Details** opens `VisitExplanationPanel` with triggering operational facts, source record ID, protocol section citation, `Human Review Required`, and `UNAPPROVED_DRAFT` indicator.
- **Member Data-Quality Warnings:** Clicking **Available Health Info** on any member in `HouseholdDetailsPage` renders `DataQualityFlagsPanel` whenever missing dates, invalid dates, conflicts, duplicates, or unverified readings exist.
- **Follow-up Task Management:** Both `HouseholdDetailsPage` and `VisitListPage` allow creating follow-up tasks (offline SQLite), detecting overdue status deterministically, rescheduling (`OVERDUE`/`PENDING`/`RESCHEDULED` -> `RESCHEDULED`), completing (`-> COMPLETED`), and viewing sync status on chronological timelines.

---

## 5. Offline Local Notifications Architecture (`@capacitor/local-notifications@9.0.0`)
- **Zero-Network Scheduling:** Creates notification channel `medshield_followup_reminders` and schedules reminders at 09:00 local device time for `due_date` (`schedule.at` + `allowWhileIdle: true`). If `due_date === operationalDate` and 09:00 has passed, schedules 15 minutes ahead.
- **Persistent State & Deduplication:** Uses `stableNotificationId(task_id)` (positive 31-bit FNV-1a integer) and persists `PersistedReminderRecord` (`notificationId`, `taskId`, `dueDate`, `scheduledForIso`, `state`) to Android `SharedPreferences` via `@capacitor/preferences`.
- **Replace on Reschedule & Cancel on Complete:** Rescheduling cancels any prior `notificationId` first before scheduling the new target date. Completing a task cancels its OS notification and persists `state: 'cancelled'`.
- **Resume Reconciliation & Honest Status:** `useFollowupTasks` reconciles active tasks on mount and on `App.addListener('appStateChange')` resume against OS `getPending()`:
  - Past-due incomplete tasks are flagged as `state: 'missed'` (never scheduled in the past or reported as delivered) and surfaced cleanly via an alert banner.
  - Permission denial records `state: 'permission_denied'` cleanly with guidance to enable notifications in Android App Info.

---

## 6. Verification Results (Run After Final Edits)
- **`tsc --noEmit`:** **PASS** (exit `0`)
- **`vitest run`:** **9 passed (9)** test files, **35 passed (35)** tests:
  - `v2Phase2NotificationsAndUI.test.ts` (**3/3**): scheduling, restart reconciliation deduplication, reschedule replacement, overdue/missed surfacing, completed cancellation, denied permissions, SSR UI rendering for `VisitExplanationPanel`/`DataQualityFlagsPanel`/`FollowupTasksCard`/`CareTimelineCard`, and end-to-end `sql.js` task + timeline persistence.
  - All 8 prior Vitest test files (`sqliteMigrations`, `v2Phase1PrioritizationAndFollowup`, `visParity`, `offlineSqliteAndAuth`, `stretchSyncAndVoice`, `adaptersAndRoles`, `operationalDate`, `formattedProtocolText`) continue to pass.
- **`npm run build` (`vite build`) + `npx cap sync android`:** **PASS** (`5` Android Capacitor plugins synced, including `@capacitor/local-notifications@9.0.0`).
- **Gradle Debug APK (`.\gradlew.bat assembleDebug` with `-Djava.net.preferIPv4Stack=true`):** **PASS** (`BUILD SUCCESSFUL in 1m 1s`) -> `app-debug.apk` (`1,159,371,064` bytes, `2026-12-17 06:11:42`).
- **`python -m pytest tests -q`:** **322 passed in 52.06s** (`0` failures).

---

## 7. Offline Verification Status & Distinction
- **Automated Verification (Completed):** Offline SQLite persistence, restart reconciliation, notification state machine, explainability/data-quality rendering, VIS parity, and FastAPI regression tests are verified via Vitest + `sql.js` + `pytest`.
- **Physical Android Device Verification (Pending ADB Phone Connection):** OS-level notification banner firing on Android 13+ after force-stop/reboot, runtime `POST_NOTIFICATIONS` system prompt, interactive tap behavior on phone screens, and Airplane Mode UI walkthrough require physical hardware testing (`adb devices -l` is empty in this workspace).

---

## 8. Android Permission Requirements
Merged from `@capacitor/local-notifications@9.0.0` library manifest into the compiled APK manifest:
- `android.permission.POST_NOTIFICATIONS` (runtime permission requested cleanly on Android 13+ before scheduling; graceful `'permission_denied'` fallback if declined)
- `android.permission.RECEIVE_BOOT_COMPLETED` & `android.permission.WAKE_LOCK` (`LocalNotificationRestoreReceiver` restores alarms across reboot)
- `android.permission.SCHEDULE_EXACT_ALARM` (declared by Capacitor plugin manifest; MedShield uses `allowWhileIdle: true` without forcing exact-alarm special settings navigation).

---

## 9. Remaining Blockers Before Phase 3 (Document Scanning & OCR)
1. **Physical Phone Verification Recommended:** Verify `POST_NOTIFICATIONS` OS prompt, reminder firing, and Phase 2 UI interactions on an Android device.
2. **Phase 3 Technology Decision Required:** Confirm offline Android OCR engine (`com.google.mlkit:text-recognition` bundled ~3–5 MB Latin/digits vs. Tesseract for Indic scripts) and APK size tolerance (`1.08 GiB` baseline).
3. **Clinical Sign-off:** `rules_bundle.json`, `ai/danger_rules.py`, and `ai/scope.py` retain `UNAPPROVED_DRAFT` / blank reviewer fields until authorized human review.
