# Offline Parity, SQLite & Build Test Report (`FULL_CODE/docs/OFFLINE_TEST_REPORT.md`)

**Reference Date:** `2026-10-26`  
**Application ID:** `org.chandrapuri.swasthyasaathi` (`Swasthya Saathi`)

---

## 1. Python ↔ TypeScript VIS Parity Results

- **Test Suite:** `FULL_CODE/frontend/src/data_engine/__tests__/visParity.test.ts`
- **Reference Dataset:** `data/ashas.csv` (5 ASHAs), `data/households.csv` (500 households), `data/household_register.csv` (2,234 members), `data/protocols/09_VIS_daily_visit_list_rules.md`
- **Observed Results:**
  - **Dev-Truth Match (`data/dev_truth_visit_list.csv` / `data/dev_truth_visit_scope.csv`):** **39 / 39 exact match** (`member_id`, `due_item`, `priority`, `status`) across all `229` scoped dev members.
  - **Full Production Register Parity (`submission/H5_visit_list.csv`):** **346 / 346 exact row-for-row parity** (`member_id`, `due_item`, `priority`) across all `2,234` members.
  - **All 7 Rule Categories Verified:** ANC (`VIS-2.1`), Td (`VIS-2.2`), HRP-followup (`VIS-2.3`), Childhood Vaccines (`VIS-3.1`), HBNC (`VIS-4.1`), MUAC (`VIS-5.2`), NCD (`VIS-5.3`), plus `0/0` BP placeholder clearing, duplicate vaccine earliest-date collapsing, and unknown vaccine code preservation (`JE`).

---

## 2. Offline Data Package, SQLite Persistence & Offline Auth Tests

- **Package Generator:** `python -m scripts.build_offline_package`
  - **Output:** `FULL_CODE/frontend/public/offline/data_package.v1.json` (git-ignored)
  - **Checksum:** `7ab49ee357141c05d48a759b7407dec7e5cd860c422e0d11ffb9fd0447b9e8a0`
  - **Credentials Check:** `contains_credentials: false`
- **SQLite & Auth Test Suite:** `FULL_CODE/frontend/src/storage/__tests__/offlineSqliteAndAuth.test.ts` (real SQLite engine via `sql.js` WASM):
  - **Initial Import & Idempotency:** Imported 5 ASHAs, 500 households, 2,234 members, and 346 visits; second import skipped via checksum (`already_up_to_date`); `PRAGMA integrity_check` = `ok`.
  - **Offline PBKDF2 Authentication:** Verified `ACCOUNT_NOT_PROVISIONED` rejection, `INVALID_CREDENTIALS` on wrong ASHA Name or wrong password, successful provisioning & login storing only salted `PBKDF2-SHA256` (`100,000` iterations) hashes, session restoration, session expiry rejection, and logout cleanup.
  - **Persistent Visit Completion:** Verified `completeVisit()` decrements pending count, increments `completed_items_count`, blocks duplicate completions, and survives package re-import.
  - **Persistent Alert Acknowledgement:** Verified `updateAlertStatus()` persists `open` → `acknowledged` in `alert_acknowledgement`.
  - **Akhil AI Boundary:** Verified `NativePluginAIAdapter` reports `pending_native_ai` honestly without fabricating answers.

---

## 3. Build & Verification Summary (Latest Run)

| Check | Command | Result |
|---|---|---|
| TypeScript typecheck | `npm run typecheck` | **PASS** (`tsc --noEmit`, 0 errors) |
| Frontend Vitest suite | `npm run test` | **PASS** (`3` files, `13` tests passed) |
| Vite production build | `npm run build` | **PASS** (`dist/` built cleanly) |
| Capacitor Android sync | `npx cap sync android` | **PASS** (`@capacitor-community/sqlite@9.0.0`, `@capacitor/app@9.0.2`, `@capacitor/preferences@9.0.2`) |
| Capacitor doctor | `npx cap doctor` | **PASS** (`[success] Android looking great!`) |
| Android debug APK build | `.\gradlew.bat assembleDebug --no-daemon` | **PASS** (`BUILD SUCCESSFUL in 54s`, `149` tasks) |
| Python backend suite | `python -m pytest -v` | **34 passed, 1 failed** (pre-existing `test_required_resources_and_gitignore` expecting `'data/'` instead of `'/data/'` in `.gitignore`) |

---

## 4. Real Phone-Only Airplane-Mode Checklist (Pending Physical/Emulator Device)

Because `adb devices` reported **no attached Android phone or running emulator** in this environment, live device airplane-mode testing could not be executed here and remains required on an Android device before declaring full end-to-end device sign-off:

| Part F Test Case | Automated / Build Evidence | On-Device Airplane-Mode Status |
|---|---|---|
| 1. APK opens | `assembleDebug` succeeded; `assets/public` verified | Pending device launch |
| 2. ASHA authentication works | Verified via `OfflineSqliteAuthAdapter` + `sql.js` | Pending device test |
| 3–6. Households, members, visit lists | Verified via `OfflineSqliteDataService` + `sql.js` | Pending device test |
| 7. VIS rules match Python reference | **39/39** dev truth + **346/346** parity verified | Verified in TypeScript engine |
| 8–9. Visit completion & alert ack persist | Verified via SQLite transactions + duplicate checks | Pending device test |
| 10–11. Survives force-stop & phone restart | Backed by native `@capacitor-community/sqlite` & `@capacitor/preferences` | Pending physical device reboot/force-stop verification |
| 12–15. No public API / FastAPI / external calls | Verified (`offline_sqlite` default, no CDNs) | Pending device network-off verification |
| **AI Assistant (Akhil)** | **PENDING** (`SwasthyaAi` native plugin not supplied yet) | **PENDING Akhil** |
