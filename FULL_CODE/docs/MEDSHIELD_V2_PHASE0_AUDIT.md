# MEDSHIELD V2 — PHASE 0: REPOSITORY & ARCHITECTURE AUDIT

**Audit Date:** 2026-12-17  
**Branch:** `feat/android-native-ai-and-sqlite-repair`  
**HEAD Commit:** `4422c727f7d9f0b9b27633e99ff6b40137ae8469` *(with local uncommitted HC-05 compliance & benchmark instrumentation edits in working tree)*  
**Phase Scope:** Strictly read-only inspection, verification, and V2 implementation planning (**no source code, rules, schemas, datasets, or submission files were modified**).

---

## 1. Executive Summary

MedShield (package `org.chandrapuri.swasthyasaathi`) is an operational **HC-05** React 19 + TypeScript + Vite 8 + Capacitor 9 Android application backed by two Python FastAPI services (`api.ai_app` on `:8000`, `api.data_app` on `:8001`), a deterministic VIS rules engine ported with verified parity to TypeScript, and a local SQLite storage layer (`schema_migrations` v1–v4 via `@capacitor-community/sqlite` on Android and `sql.js` in Vitest). On Android (`arm64-v8a`, `minSdkVersion 26`, `compileSdk/targetSdk 37`), native plugins bundle **Qwen2.5-0.5B-Instruct q4_k_m GGUF** via JNI `llama.cpp`, **multilingual-e5-small ONNX** (`onnxruntime-android:1.32.0`), FAISS/BM25 hybrid retrieval, offline **Vosk Telugu STT** (`vosk-android:0.3.75`), and Android **`TextToSpeech`**.

Across the four proposed **MedShield V2** capabilities:
- **Feature 1 (Intelligent Visit Prioritization)** is **partially implemented** today (`3` priority tiers, overdue detection, VIS-5.1 high-risk flags, `rule_id`/`source_section` traceability, malformed-input cleaning), lacking explicit rule-version metadata, deterministic UI conflict-audit surfaced per member, and structured clinician-review sign-off metadata.
- **Feature 2 (Household Follow-up Intelligence)** is **partially implemented** (`visit_completion`, `followup_note`, `alert_acknowledgement`, transactional `sync_queue`), lacking unified chronological member/household timelines, missed-visit escalation tracking, rescheduling, due-date task state machines, and offline local notifications (`@capacitor/local-notifications`).
- **Feature 3 (Document Scanning & Extraction)** is **not implemented** (no camera capture plugin, no offline OCR runtime, no document image store, no extraction confidence/human verification workflow).
- **Feature 4 (Geographic Household Visit Planning)** is **not implemented** (zero lat/lon/GPS fields exist in CSVs or SQLite tables; no offline map renderer, tile store, clustering, or TSP/VRP routing library exists).

Critically, **clinical safety sign-off blocks production rule claims**: `FULL_CODE/rules_bundle.json` carries `"approval_status": "UNAPPROVED_DRAFT"` (`approved_by: ""`), and both `FULL_CODE/ai/danger_rules.py` and `FULL_CODE/ai/scope.py` have empty `APPROVED_BY = ""` and `APPROVED_ON = ""`. No physical Android device is connected over ADB during this session (`adb devices -l` empty), so native Android runtime verification on device hardware remains unverified in this workspace beyond compiled APK packaging and automated tests.

---

## 2. Verified Existing Architecture

| Layer | Verified Technology & Key Files |
|---|---|
| **Git State** | Branch `feat/android-native-ai-and-sqlite-repair`, HEAD `4422c727f7d9f0b9b27633e99ff6b40137ae8469`; prior commits `4422c72`, `421d214`, `5e01b26`, `fb3a259`, `2542b7f`, `0dbaf38`, `aa4d118`. Local working tree holds uncommitted HC-05 V1 polish (`OfflineVoicePlugin.java` TTS, `schema.ts` v4 `referral_sms_outbox`, `SwasthyaAiEngine.java` perf telemetry, `ProfilePage.tsx`, `benchmark_android.ps1`). |
| **Frontend Web/App Shell** | React `19.3.1`, TypeScript `7.0.2`, Vite `8.4.4`, `react-router-dom` `7.18.7`, `lucide-react` `1.92.0` (`FULL_CODE/frontend/package.json`). Routes under `/asha/*`: `overview`, `visits`, `households`, `households/:householdId`, `assistant`, `alerts`, `profile` (`AshaRoutes.tsx`). |
| **Mobile Runtime** | Capacitor `9.2.0` (`capacitor.config.ts`: `appId: 'org.chandrapuri.swasthyasaathi'`, `appName: 'MedShield'`, `androidScheme: 'https'`, `allowMixedContent: false`). Android plugins: `@capacitor-community/sqlite@9.0.0`, `@capacitor/app@9.0.2`, `@capacitor/network@9.0.2`, `@capacitor/preferences@9.0.2`, custom `OfflineVoicePlugin.java`, custom `SwasthyaAiPlugin.java`. |
| **Native AI Runtime (Android)** | `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/`: `SwasthyaAiPlugin.java`, `SwasthyaAiEngine.java`, `DangerEngine.java`, `ScopeClassifier.java`, `HybridRetriever.java`, `AnswerEngine.java`, `E5Embedder.java`, `E5Tokenizer.java`, `LlamaBridge.java`, `AiNormalizer.java`, `MultilingualHelper.java`. C++ JNI in `src/main/cpp/swasthya_llama_jni.cpp`. `abiFilters 'arm64-v8a'`. `app-debug.apk` size ~`1.16 GB` (`1,159,355,200` bytes). |
| **Local Storage & Sync** | `FULL_CODE/frontend/src/storage/`: `sqliteDriver.ts`, `schema.ts` (v1–v4), `dataPackageImporter.ts`, `offlineBootstrap.ts`, `offlineDataService.ts`, `syncEngine.ts`. Server sync store in `FULL_CODE/api/sync_store.py`. |
| **Python Backends & Data Engine** | `FULL_CODE/ai/` (6-gate pipeline), `FULL_CODE/data_engine/` (`loader.py`, `cleaner.py`, `mapping.py`, `vis_parser.py`, `rules.py`, `visit_list.py`, `service.py`), `FULL_CODE/api/` (`main.py`, `ai_app.py`, `ai_routes.py`, `data_app.py`, `visit_routes.py`, `sync_store.py`). |

---

## 3. Existing Feature Coverage (All 12 Preserved Components)

| # | Component | Actual Source Files | Current Implementation & Interfaces | Available Tests | Known Limitations | Verified Physically on Android? |
|---|---|---|---|---|---|---|
| 1 | **Offline AI Assistant** | `FULL_CODE/ai/pipeline.py`, `answer.py`; native `SwasthyaAiPlugin.java`, `SwasthyaAiEngine.java`; frontend `aiAdapter.ts`, `aiService.ts`, `nativeAiPlugin.ts`, `useAI.ts` | Python `Assistant.ask()` + Android `SwasthyaAi.ask()` (`Qwen2.5-0.5B-Instruct q4_k_m.gguf`) | `tests/test_pipeline.py`, `test_answer.py`, `test_ai_api.py`, `adaptersAndRoles.test.ts` | `1.1 GB` free-space extraction guard + `~921 MiB` AI assets; high memory risk on 2–3 GB RAM devices | **Previously tested in Airplane Mode by user (Turn 42 report); not benchmarked via ADB in this session** |
| 2 | **Protocol RAG Retrieval** | `FULL_CODE/ai/kb.py`, `embedder.py`, `retrieve.py`, `build_index.py`; Java `E5Embedder.java`, `E5Tokenizer.java`, `HybridRetriever.java` | Hybrid BM25 + multilingual-e5-small ONNX cosine retrieval over `107` leaf sections (`DEFAULT_COS_FLOOR = 0.80`) | `tests/test_retrieve.py`, `test_ai_api.py` | Operational household context (`member_id`) is not auto-grounded into RAG prompts yet (`SwasthyaAiPlugin` reads `member_id` as arg, unused in inference) | **Not benchmarked via ADB** |
| 3 | **Emergency Danger Detection** | `FULL_CODE/ai/danger_rules.py`, `danger.py`, `rules_bundle.json`; Java `DangerEngine.java` | Deterministic rule evaluation runs before scope, retrieval, and LLM | `tests/test_danger.py`, `test_dev_gate.py`, `test_rule_sources.py`, `danger_dev_check.py` | `APPROVED_BY=""` & `approval_status="UNAPPROVED_DRAFT"`; requires `require_human_approval=True` for clinical deployment | **AI safety tested earlier on phone; ADB logs pending** |
| 4 | **Clinical Scope & Refusal** | `FULL_CODE/ai/scope.py`; Java `ScopeClassifier.java`; frontend `RefusalCard.tsx` | Rule-based out-of-scope blocking (antibiotic doses, non-protocol diseases, labs) + MO/ANM redirect | `tests/test_scope.py`, `test_scope_sources.py`, `adaptersAndRoles.test.ts` | `APPROVED_BY=""` in `ai/scope.py` | **Unverified via ADB** |
| 5 | **Protocol Citations** | `FULL_CODE/ai/answer.py`, `api/ai_routes.py`; frontend `ChatMessage.tsx`, `AIAssistantPage.tsx` (`getSection`) | Cites 1–2 leaf section IDs (`MAX_CITATIONS = 2`) with interactive modal viewer | `test_pipeline.py`, `evaluate.py` checks, `formattedProtocolText.test.ts` | Fixed 400-char answer window optimizes evaluator scoring over long counseling | **Tested earlier on phone (Turn 42)** |
| 6 | **Household & Member Access** | `FULL_CODE/data_engine/service.py`, `api/visit_routes.py`, `storage/offlineDataService.ts`, `useHouseholds.ts`, `HouseholdsPage.tsx`, `HouseholdDetailsPage.tsx` | 500 households, 2,234 members imported via `data_package.v1.json` into SQLite and queried offline | `test_phase1_loader.py`, `test_phase6_api_and_submission.py`, `offlineSqliteAndAuth.test.ts` | Read-only demographic/register baseline; edits go to `visit_completion` / `followup_note`, not base `member` mutations | **Tested earlier offline (Turn 42)** |
| 7 | **VIS Daily Visit List** | `FULL_CODE/data_engine/vis_parser.py`, `rules.py`, `visit_list.py`; `FULL_CODE/frontend/src/data_engine/*.ts`; `utils/operationalDate.ts` | Evaluates ANC, Td, HBNC, vaccines, MUAC, NCD using device local calendar date (`YYYY-MM-DD`) in prod and `2026-10-26` in tests | `test_phase3_vis_parser.py`, `test_phase4_rules.py`, `test_phase5_validation.py`, `visParity.test.ts` (`39/39` dev, `346/346` parity), `operationalDate.test.ts` | Completed visits update `visit_completion`, not full continuous longitudinal rescheduling cycles | **Tested earlier offline (Turn 42)** |
| 8 | **Offline Authentication** | `FULL_CODE/frontend/src/services/auth/offlineAuthAdapter.ts`, `storage/schema.ts` (`asha_credentials`) | Verifies ASHA ID & name against local SQLite; hashes password with `PBKDF2-HMAC-SHA256` (`100,000` iterations, 16-byte random salt); stores session in Capacitor Preferences (`12h` / `7d`) | `sqliteMigrations.test.ts`, `offlineSqliteAndAuth.test.ts`, `adaptersAndRoles.test.ts` | Account provisioning (`activate/reset`) requires matching `asha_id` + `asha_name` present in bundled register (synthetic demo baseline) | **Tested earlier offline (Turn 42)** |
| 9 | **Local Persistence** | `FULL_CODE/frontend/src/storage/sqliteDriver.ts`, `schema.ts`, `offlineBootstrap.ts` | `@capacitor-community/sqlite` on Android, `sql.js` in tests; transactional `runMigrations()` up to v4 with column existence guards | `sqliteMigrations.test.ts` (Scenarios A–F), `offlineSqliteAndAuth.test.ts` | Browser web mode uses in-memory `sql.js` (non-persistent across full reloads unless running Live API mode); native Android persists to SQLite DB | **Native v3 SQLite verified offline earlier; v4 migration (`referral_sms_outbox`) pending phone check** |
| 10 | **Telugu Offline Voice** | `OfflineVoicePlugin.java`, `offlineVoiceService.ts`, `VoiceNoteControl.tsx` | Offline Vosk (`vosk-model-small-te`) STT with manual review before confirm + Android `TextToSpeech` voice output | `stretchSyncAndVoice.test.ts` (WER helpers, state/validation checks) | ASR quality depends on speaker clarity/mic hardware in small `te` model; TTS `speak()` newly added, unverified on phone | **STT tested on Visit notes earlier; AI Chat mic & new TTS output pending phone check** |
| 11 | **Offline Sync Queue** | `FULL_CODE/frontend/src/storage/syncEngine.ts`, `offlineDataService.ts`; `FULL_CODE/api/sync_store.py`, `visit_routes.py` | Persistent SQLite `sync_queue` (`pending/syncing/synced/failed/conflict`), crash recovery, exponential backoff (`2s`–`5m`), HMAC bearer token sync (`/v1/data/sync/*`), idempotency, conflict checks | `stretchSyncAndVoice.test.ts`, `tests/test_sync_api.py` | Uses raw `.local` mDNS or HTTPS on Android (`network_security_config.xml` blocks raw `192.168.x.x` HTTP unless configured); `referral_sms_outbox` not synced to server endpoint yet | **Pending physical Android LAN sync verification** |
| 12 | **Android Native AI** | `SwasthyaAiPlugin.java`, `SwasthyaAiEngine.java`, `LlamaBridge.java`, `swasthya_llama_jni.cpp`, `SwasthyaAiBenchmarkTest.java` | Native C++/JNI llama.cpp + ONNX Runtime Mobile packaged for `arm64-v8a` | `SwasthyaAiBenchmarkTest.java` compiled into `app-debug-androidTest.apk` | Only `arm64-v8a` ABI supported (`build.gradle`); no `armeabi-v7a`; runtime RAM/CPU benchmarks still uncollected on device | **Previously ran on device (Turn 42), new `SwasthyaPerf` telemetry pending ADB run** |

---

## 4. Four-Feature Coverage Matrix

| Feature | Requirement | Existing Implementation | Evidence / Files | Status | Gap | Dependency |
|---|---|---|---|---|---|---|
| **1. Intelligent Visit Prioritization** | Urgency categories | Fixed Priority `1, 2, 3` (`Immediate / Urgent` P1 high-risk & HBNC, `Overdue` P2, `Due Today/Week` P3) + AI emergency layer (`IMMEDIATE_108`, `SAME_DAY_MO`) | `data_engine/rules.py`, `frontend/src/data_engine/rules.ts`, `rules_bundle.json` | `IMPLEMENTED_NOT_PHYSICALLY_VERIFIED` *(on V2 audit criteria; VIS parity verified in tests)* | Cannot dynamically adjust sub-priorities beyond VIS-5.1–5.3 without rule specification | Clinical/programme rules governance if tiers expand |
| **1. Intelligent Visit Prioritization** | Overdue visit detection | Window & grace logic (`overdue` / `due_today` / `due_this_week`) | `data_engine/rules.py` (`_classify_grace_status`), `frontend/src/data_engine/rules.ts` | `IMPLEMENTED_AND_VERIFIED` *(dev parity 39/39, 346/346)* | Does not auto-reopen overdue items if marked completed prematurely | None for current VIS spec; V2 re-scheduling needs Event Timeline |
| **1. Intelligent Visit Prioritization** | Attention flags | `is_high_risk` (`VIS-5.1`), `priority == 1` high-risk alerts (`HRP-followup`) | `data_engine/rules.py` (`is_member_high_risk`), `offlineDataService.ts` (`getEscalationAlerts`) | `PARTIALLY_IMPLEMENTED` | No explicit attention flags for missing critical dates, contradictory clinical values, or OCR-pending unverified fields | Vidwan (`cleaner.py` warning flags surfaced to UI) + Clinical sign-off |
| **1. Intelligent Visit Prioritization** | Explainable deterministic rules | Every `VisitItem` stores `rule_id` and `source_section` | `rules.py`, `rules.ts`, `schema.ts` (`visit` table) | `PARTIALLY_IMPLEMENTED` | UI displays `source_section` / `rule_id` badge, but lacks structured human-readable reason string & triggering values breakdown | Vidwan (`VisitItemOut` extension `reason_summary`, `trigger_values_json`) |
| **1. Intelligent Visit Prioritization** | Rule versions & traceable source records | `data_package_metadata` stores `package_version`, `source_checksum`, `vis_protocol_json`; `rules_bundle.json` has `"version": "1"` | `schema.ts`, `dataPackageImporter.ts`, `rules_bundle.json` | `PARTIALLY_IMPLEMENTED` | Individual `visit` rows do not store `rule_version` or link to register/capture snapshot checksum; server `synced_visit_completions` lacks rule version | Vidwan schema migration + package importer |
| **1. Intelligent Visit Prioritization** | Missing/conflicting data handling | Python `cleaner.py` & TS `cleaner.ts` collect parse anomalies & invalid/placeholder readings without crashing | `data_engine/cleaner.py`, `frontend/src/data_engine/cleaner.ts` | `PARTIALLY_IMPLEMENTED` | Anomalies are not persisted in SQLite `member` or surfaced as "Verify Missing/Conflicting Record" attention cards to ASHAs | Vidwan (`data_quality_flags_json` column) + Rajeev UI banner |
| **1. Intelligent Visit Prioritization** | Human review requirements | Deterministic rules isolate clinical thresholds; UI warns "Clinician-assisting workflow only" | `ai/pipeline.py`, `LoginPage.tsx`, `AIAssistantPage.tsx`, `rules_bundle.json` | `BLOCKED_BY_APPROVAL` *(for clinical sign-off)* | `rules_bundle.json` is `UNAPPROVED_DRAFT`; `danger_rules.py` & `scope.py` have `APPROVED_BY = ""`; prioritization edits have no clinician sign-off log | Authorized clinician/team reviewer sign-off (`APPROVED_BY` / `APPROVED_ON`) |
| **2. Household Follow-up Intelligence** | Household & member timelines | Household details list members, current due visits, and reverse-chronological `followup_note` entries | `HouseholdDetailsPage.tsx`, `offlineDataService.ts` (`getHousehold`, `getMember`, `getFollowupNotes`) | `PARTIALLY_IMPLEMENTED` | No unified chronological timeline merging register baseline events (ANC/TD/HBNC/MUAC/NCD dates), completions, alert updates, notes, and escalations | Vidwan (`member_event` timeline model) + Rajeev UI timeline component |
| **2. Household Follow-up Intelligence** | Missed visit detection | `status === 'overdue'` computed in VIS engine | `rules.py`, `rules.ts`, `OverviewPage.tsx` | `PARTIALLY_IMPLEMENTED` | No dedicated missed-visit counter/streak history or automatic follow-up task spawning when an expected date passes uncompleted | Vidwan (`followup_task` table & engine) |
| **2. Household Follow-up Intelligence** | Follow-up task creation | Workers can complete existing VIS tasks (`completeVisit`) or attach free-text `followup_note` | `offlineDataService.ts` (`completeVisit`, `addFollowupNote`) | `NOT_IMPLEMENTED` *(for structured assignable/due follow-up tasks)* | Cannot create structured ad-hoc/rule-driven follow-up tasks (`task_type`, `due_date`, `priority`, `assigned_by`, `source_event_id`) | Vidwan (SQLite + Sync schema) + Rajeev UI |
| **2. Household Follow-up Intelligence** | Due-date tracking | Static `due_date` on `visit` table | `schema.ts`, `rules.ts` | `PARTIALLY_IMPLEMENTED` | `visit_completion` ends tracking for `(member_id, due_item)` instead of tracking multi-step scheduled follow-ups | Vidwan |
| **2. Household Follow-up Intelligence** | Local reminders | None | `package.json`, `AndroidManifest.xml` (no notification plugin) | `NOT_IMPLEMENTED` | No `@capacitor/local-notifications`, notification permission flow, or deterministic local scheduler on device | Rajeev (`@capacitor/local-notifications` or native `WorkManager`/`AlarmManager`) |
| **2. Household Follow-up Intelligence** | Completion & rescheduling | `completeVisit` inserts immutable `visit_completion` | `offlineDataService.ts` (`completeVisit`) | `PARTIALLY_IMPLEMENTED` | No rescheduling (`rescheduleTask` with new `due_date` + reason) or revisit/reopen workflow | Vidwan + Rajeev |
| **2. Household Follow-up Intelligence** | Persistent event history | Separate tables (`visit_completion`, `alert_acknowledgement`, `followup_note`, `referral_sms_outbox`) | `schema.ts` | `PARTIALLY_IMPLEMENTED` | Append-only unified audit/event log (`event_id`, `actor`, `prev_state`, `next_state`, `created_at`) does not exist | Vidwan (append-only `care_event` table) |
| **2. Household Follow-up Intelligence** | Offline synchronization | `sync_queue` syncs `visit_completion`, `alert_status_update`, `followup_note` to FastAPI `/v1/data/sync` | `syncEngine.ts`, `api/sync_store.py`, `visit_routes.py` | `IMPLEMENTED_NOT_PHYSICALLY_VERIFIED` | New V2 entities (`followup_task`, `task_reschedule`, `care_event`, `referral_sms_outbox`) not in `sync_queue` CHECK constraint or FastAPI `/sync` validator | Vidwan |
| **3. Document Scanning & Extraction** | Document/image capture | None (`@capacitor/camera` absent, no `CAMERA` permission or `getUserMedia` capture) | `package.json`, `AndroidManifest.xml` | `NOT_IMPLEMENTED` | Need Capacitor Camera or native `CameraX` capture + image compression + EXIF orientation normalization | Rajeev |
| **3. Document Scanning & Extraction** | Offline OCR | None | `build.gradle`, `assets/` (no MLKit or Tesseract) | `NOT_IMPLEMENTED` | Need Android offline OCR (`com.google.mlkit:text-recognition` bundled or Tesseract Android) without network dependency | Rajeev (Android bridge) + Akhil (OCR parsing/post-processing coordination) |
| **3. Document Scanning & Extraction** | Candidate field extraction | None | — | `NOT_IMPLEMENTED` | Need deterministic regex/unit parser extracting BP, Hb, RBS, ANC date, EDD, weight, vaccines from raw OCR text | Akhil / Vidwan shared deterministic parser (no LLM clinical invention) |
| **3. Document Scanning & Extraction** | OCR confidence display | None | — | `NOT_IMPLEMENTED` | Need per-field confidence score (`0.0–1.0`) / bounding box highlight & explicit low-confidence warnings | Rajeev UI + OCR plugin contract |
| **3. Document Scanning & Extraction** | Original document preservation | None | — | `NOT_IMPLEMENTED` | Store original/compressed document image offline in private app storage (`Context.getFilesDir()/scanned_docs/`) referenced by SHA-256 + `document_id` (not public gallery) | Rajeev (Android file store) + Vidwan (`document_record` table) |
| **3. Document Scanning & Extraction** | Human correction & verification | None | — | `NOT_IMPLEMENTED` | Strict mandatory confirmation UI: OCR fields remain `"unverified_candidate"` until ASHA reviews/edits every extracted field | Rajeev UI + Safety rule enforcement |
| **3. Document Scanning & Extraction** | Authorized saving | None (member clinical columns are read-only from baseline import) | `offlineDataService.ts`, `sync_store.py` | `NOT_IMPLEMENTED` | Saving verified extracted values requires checking ASHA authorization (`household.asha_id == currentAshaId`) + separate verified overlay/observation table | Vidwan |
| **3. Document Scanning & Extraction** | Audit history | None | — | `NOT_IMPLEMENTED` | Must record raw OCR JSON, candidate values, human-edited values, verifier `asha_id`, timestamp, and document checksum | Vidwan |
| **3. Document Scanning & Extraction** | Secure local storage | Existing SQLite (`swasthya_saathi` `no-encryption`), Android internal `filesDir` | `sqliteDriver.ts`, `offlineAuthAdapter.ts` | `PARTIALLY_IMPLEMENTED` *(DB pattern exists; doc storage absent)* | Document files must sit in app-private `filesDir` (never external storage) with explicit deletion/cleanup & PII exclusion from logs | Rajeev + Vidwan |
| **4. Geographic Household Visit Planning** | Household location records | None (`households.csv` & `household` table have only `village`, `house_no`) | `data/households.csv`, `FULL_CODE/frontend/src/storage/schema.ts` | `NOT_IMPLEMENTED` | Zero `latitude`, `longitude`, `accuracy_m`, `coord_status` (`verified`/`unverified`/`missing`), or village centroids exist anywhere | **External/synthesized coordinate dataset OR on-device field GPS tagging workflow** + Vidwan schema |
| **4. Geographic Household Visit Planning** | Offline map display | None | `package.json`, `build.gradle`, `assets/` | `NOT_IMPLEMENTED` | No map renderer (`MapLibre GL JS` / `Leaflet`) or offline vector/raster tile pack (`PMTiles`/`MBTiles`) bundled or cached | Licensing/storage approval + Rajeev |
| **4. Geographic Household Visit Planning** | Household grouping | Visits & households only grouped/filtered alphabetically by `village` string | `offlineDataService.ts`, `VisitListPage.tsx`, `HouseholdsPage.tsx` | `PARTIALLY_IMPLEMENTED` *(text village filter only)* | No spatial clustering (village centroid fallback / proximity cluster / hamlets) | Geo data + Vidwan (`geoPlanner`) |
| **4. Geographic Household Visit Planning** | Proximity calculation | None | — | `NOT_IMPLEMENTED` | Need deterministic Haversine distance + estimated walking time calculator (TS/Python, offline, zero map API calls) | Coordinate data + Vidwan |
| **4. Geographic Household Visit Planning** | Route optimization | None | — | `NOT_IMPLEMENTED` | Need deterministic priority-constrained route ordering (P1 urgent visits NEVER downgraded below P3; optimize distance within priority bands or hard P1-first constraints) | Coordinate data + Vidwan |
| **4. Geographic Household Visit Planning** | Manual route adjustment | None | — | `NOT_IMPLEMENTED` | Need ASHA reorder controls (move up/down, pin stop #1, skip/defer stop) persisted offline per date | Rajeev UI + Vidwan SQLite state |
| **4. Geographic Household Visit Planning** | Visit completion tracking | `completeVisit()` marks `visit_completion` per `(member_id, due_item)` | `offlineDataService.ts`, `VisitListPage.tsx` | `PARTIALLY_IMPLEMENTED` | Need route-stop rollup (household has `N` members due -> stop shows remaining/completed progress live) | Vidwan + Rajeev |
| **4. Geographic Household Visit Planning** | Missing/unverified coordinate handling | N/A (`0%` coordinates exist today) | — | `NOT_IMPLEMENTED` | Must gracefully list unlocated households in a separate "Unmapped / Capture GPS" bucket using village grouping without crashing map/route optimizer | Rajeev + Vidwan |

---

## 5. Actual Database & Schema Findings

### 5.1 Bundled CSV Schemas (`data/`, Synthetic Hackathon Data)
- `ashas.csv` (`5` rows): `asha_id`, `asha_name`, `villages`
- `households.csv` (`500` rows): `household_id`, `village`, `asha_id`, `house_no`, `head_member_id`, `head_name`, `members_count` **(No latitude/longitude)**
- `household_register.csv` (`2,234` rows): `member_id`, `household_id`, `village`, `asha_id`, `name`, `relation`, `sex`, `dob`, `pregnant`, `lmp_date`, `edd`, `anc_visit_dates`, `last_anc_bp`, `last_hb_gdl`, `td_booster_eligible`, `td_doses`, `place_of_delivery`, `birth_weight_kg`, `hbnc_visits_done`, `child_vaccines`, `last_muac_cm`, `last_muac_date`, `bilateral_pitting_oedema`, `ncd_condition`, `last_bp_check_date`, `last_bp_reading`, `last_sugar_check_date`, `last_rbs_mg_dl`

### 5.2 Device SQLite Schema (`FULL_CODE/frontend/src/storage/schema.ts`, `CURRENT_SCHEMA_VERSION = 4`)
- **Migration v1 (`initial_offline_schema`):**
  - `schema_migrations(version, name, applied_at)`
  - `asha(asha_id, asha_name, villages_json, households_count, members_count)`
  - `asha_credentials(asha_id, password_hash, password_salt, hash_algorithm, iterations, is_active, provisioned_at, updated_at)`
  - `household(household_id, house_no, village, asha_id, head_member_id, head_name, members_count)`
  - `member(...)` (typed demographic/ANC/HBNC/IMM/MUAC/NCD fields + `raw_json`)
  - `visit(visit_key, member_id, member_name, household_id, house_no, village, asha_id, due_item, priority, status, due_date, is_high_risk, source_section, rule_id)`
  - `visit_completion(completion_id, visit_key, member_id, due_item, asha_id, completed_at, notes)`
  - `alert_acknowledgement(alert_id, asha_id, member_id, household_id, status, source_section, title, description, severity, trigger_source, recommended_action, recorded_at, updated_at, updated_by_asha_id)`
  - `data_package_metadata(package_id, package_version, schema_version, reference_date, generated_at, imported_at, source_checksum, ashas_count, households_count, members_count, visits_count, vis_protocol_json)`
- **Migration v2 (`dynamic_operational_date_recalc`):** Adds `member.raw_register_json`, `data_package_metadata.vis_markdown`, `data_package_metadata.last_evaluated_date`.
- **Migration v3 (`offline_notes_and_sync_queue`):**
  - `followup_note(note_id, asha_id, household_id, member_id, note_text, note_language, created_at, updated_at)`
  - `sync_queue(operation_id, operation_type CHECK IN ('visit_completion', 'alert_status_update', 'followup_note'), entity_key, asha_id, payload_json, status CHECK IN ('pending','syncing','synced','failed','conflict'), retry_count, next_retry_at, last_error, conflict_detail, server_ack_id, created_at, updated_at, synced_at)`
- **Migration v4 (`offline_referral_sms_outbox`):**
  - `referral_sms_outbox(sms_id, source_type CHECK IN ('ai_escalation','high_risk_alert'), source_ref_id, asha_id, household_id, member_id, section_ids_json, sms_body, status CHECK IN ('queued','dispatched_sms'), created_at, updated_at)`

### 5.3 Server Sync SQLite Schema (`FULL_CODE/api/sync_store.py`)
- Tables: `sync_server_meta`, `synced_operations`, `synced_visit_completions`, `synced_alert_acknowledgements`, `synced_followup_notes`.
- Validation: Enforces HMAC-signed Bearer token identity (`claims["sub"] == op.asha_id`), rejects forbidden credential keys in payload, enforces idempotency via `operation_id`, and detects server-newer conflicts by timestamp comparison (`client_updated_at`).

### 5.4 Date/Time, IDs & Reuse Analysis
- **Dates:** Register clinical dates & due dates use `YYYY-MM-DD`; operational device date uses `getDeviceLocalDateIso()` (`operationalDate.ts`, avoiding UTC off-by-one shifts); sync/event timestamps use ISO-8601 UTC (`new Date().toISOString()`).
- **Reusable Now:** `asha`, `household`, `member`, `visit`, `visit_completion`, `alert_acknowledgement`, `followup_note`, `sync_queue`, `data_package_metadata`.
- **New Contracts/Migrations Needed:** `member` data quality annotations & verified measurement overlay (`clinical_observation`), `followup_task` + `care_event`, `scanned_document` + `ocr_extraction_audit`, `household_location` + `visit_route_plan`, and widened `sync_queue` / `visit_routes.py` operation types.

---

## 6. Existing API & Plugin Inventory

### 6.1 AI Service (`FULL_CODE/api/ai_app.py` / `api/main.py` — port `8000`)
- `GET /v1/health` (`AIHealthOut`)
- `POST /v1/ask` (`AIAskRequest` -> `AIAskResponse`)
- `GET /v1/sections/{section_id}` (`ProtocolSectionOut`)

### 6.2 Data & Sync Service (`FULL_CODE/api/data_app.py` / `api/visit_routes.py` — port `8001`)
- `POST /v1/data/auth/login`
- `GET /v1/data/health`
- `GET /v1/data/ashas`
- `GET /v1/data/visit-list` (`asha_id`, `priority`, `status`, `village`)
- `GET /v1/data/households` (`asha_id`, `village`)
- `GET /v1/data/households/{household_id}`
- `GET /v1/data/members/{member_id}`
- `POST /v1/data/sync/token`
- `POST /v1/data/sync` (accepts batch up to 200 ops of `visit_completion`, `alert_status_update`, `followup_note`)
- `GET /v1/data/sync/status` (Bearer-protected per-ASHA server summary)

### 6.3 Native Android Capacitor Plugins (`MainActivity.java`)
- `SwasthyaAi` (`getHealth`, `ask`, `getSection`)
- `OfflineVoice` (`getCapabilities`, `preloadModel`, `startListening`, `stopListening`, `cancelListening`, `speak`, `stopSpeaking`)

---

## 7. Offline Capability Assessment (Web vs. Android)

> **Critical distinction:** The desktop Vite web build stores offline SQLite in **in-memory** `sql.js` (non-persistent across full browser reload and incapable of native GGUF/Vosk/Camera/LocalNotifications/Offline Tiles). **Full phone-only offline V2 features target the Android Capacitor runtime (`SQLite` + native file storage + native plugins)**, with `sql.js` mirroring business logic for Vitest unit/parity tests.

- **A. Implemented and verified offline (previously physically tested on phone by user, Turn 42, plus automated tests):** Offline launch, PBKDF2 SQLite login, household/member browsing, VIS visit list with local operational date, AI Assistant initialization/answering/citations/danger rules/refusals, Telugu Vosk voice input in visits, offline visit completion persistence across force-stop.
- **B. Implemented, NOT physically verified offline on device:** Android `SwasthyaAiBenchmarkTest` + `SwasthyaPerf` RAM/CPU telemetry, `OfflineVoice.speak()` Android TTS output, SQLite v4 `referral_sms_outbox`, AI Chat Telugu mic capture end-to-end, household follow-up notes + full Android-to-LAN sync cycle (`adb devices -l` was empty).
- **C. Partially implemented:** Feature 1 (explainable reasons, missing/conflicting field flags, rule-version stamping per row), Feature 2 (timelines, missed-visit escalations, structured tasks, rescheduling, append-only history).
- **D. Not implemented:** Feature 2 local notifications; all of Feature 3 (Camera, offline OCR, confidence UI, doc preservation, verification gate, audit); most of Feature 4 (coordinates schema/GPS tagging, offline map tiles/renderer, spatial proximity/route optimizer, manual route order persistence).
- **E. Requires external data or approval:**
  1. Clinical sign-off (`UNAPPROVED_DRAFT` -> human review in `rules_bundle.json`, `danger_rules.py`, `scope.py`).
  2. Geographic coordinates (missing from `households.csv` — either synthetic coordinate enrichment for the 500 Chandrapuri households + ASHA GPS tagging, or field capture policy).
  3. Offline base map package & licensing selection for Chandrapuri / target region (`OSM` ODbL tile extract or offline MBTiles/PMTiles).

---

## 8. Clinical Safety Dependencies & Invariants

**Verified Draft Status:**
- `FULL_CODE/rules_bundle.json` lines 2–5: `"version": "1"`, `"approval_status": "UNAPPROVED_DRAFT"`, `"approved_by": ""`, `"approved_on": ""`.
- `FULL_CODE/ai/danger_rules.py` lines 11–12: `APPROVED_BY = ""`, `APPROVED_ON = ""`.
- `FULL_CODE/ai/scope.py` lines 14–15: `APPROVED_BY = ""`, `APPROVED_ON = ""`.
- `FULL_CODE/ai/pipeline.py` lines 33–45 & 96–97: `require_approval()` throws `RuntimeError` if `require_human_approval=True` while approval fields remain blank (`api/main.py` passes `require_human_approval=False` during development).

**Mandatory V2 Safety Guardrails:**
1. **No LLM Urgency/Threshold Decisions:** Feature 1 prioritization, Feature 2 missed-visit severity, Feature 3 field validation ranges, and Feature 4 route priority locks must run purely deterministically without calling Qwen.
2. **Human Verification Firewall on OCR:** Extracted document values MUST be saved into a quarantine state (`verification_status = 'unverified_candidate'`) and NEVER written into verified clinical observations or VIS re-evaluation until an authenticated ASHA manually inspects every field + confidence score and explicitly confirms save.
3. **Priority-Safe Routing:** Feature 4 route optimization MUST enforce lexicographical or hard-band ordering: `P1` high-risk/urgent stops cannot be reordered after lower-priority stops purely to shorten walking distance, and any manual override of a P1 stop requires an explicit warning + logged reason.
4. **Preserve Gate Parity:** Zero edits to existing `ai/danger_rules.py`, `ai/scope.py`, `rules_bundle.json`, or VIS clinical thresholds without formal clinical sign-off.

---

## 9. Team Ownership & Integration Boundaries

| Owner | Owned Modules (Existing + V2 Extensions) | Cross-Owner Interfaces |
|---|---|---|
| **Akhil (AI/ML & Native Inference)** | `FULL_CODE/ai/*`, `api/ai_routes.py`, `api/ai_app.py`, `android/.../ai/*`, `nativeAiPlugin.ts`. **V2 Extension:** Deterministic clinical entity/measurement parser from raw OCR text + optional member/protocol question contextualization (strictly without modifying Gate 1 danger rules). | Consumes `MemberDetailOut` + verified observations cleanly via JSON DTO; provides deterministic `OcrExtractionParser.parse(rawOcrText)` -> `{ fieldKey, rawValue, normalizedValue, unit, patternConfidence }`. |
| **Rajeev (Frontend, Mobile & Offline Auth)** | `FULL_CODE/frontend/src/auth/*`, `components/*`, `roles/*`, `services/auth/*`, `MainActivity.java`, `OfflineVoicePlugin.java`, Capacitor plugins. **V2 Extension:** Camera capture UI, Android Camera/OCR/LocalNotification/Geolocation bridges, Timeline UI, OCR Verification & Image Preview UI, Offline Map & Route Reorder UI. | Calls Vidwan's `OfflineSqliteDataService` V2 interfaces and `OfflineSyncEngine`; invokes Akhil's OCR candidate parser & existing `SwasthyaAi` plugin. |
| **Vidwan (Backend, Data Engine, Schemas & Sync)** | `FULL_CODE/data_engine/*`, `api/visit_routes.py`, `api/sync_store.py`, `frontend/src/data_engine/*`, `frontend/src/storage/*`, `frontend/src/utils/*`. **V2 Extension:** Explainable rule trace + data quality flags (Feature 1), Follow-up task/timeline/event schemas + engine (Feature 2), Document/OCR verification & observation overlay tables + sync ops (Feature 3), Location + route clustering/optimization engine + sync ops (Feature 4). | Exposes versioned TypeScript interfaces (`domain.ts` + `offlineDataService.ts`) to Rajeev; extends FastAPI `/v1/data/sync` & `ServerSyncStore` idempotently. |

---

## 10. Proposed Architecture (Minimal-Disruption Extension)

1. **Operational vs. Knowledge Base Separation:** Keep the protocol RAG index (`FULL_CODE/index/`, `assets/ai/`) completely read-only and separate from operational SQLite (`swasthya_saathi` DB).
2. **Additive Clean Overlay Pattern (No Destructive Mutability):** Instead of overwriting baseline `member` import rows destructively (which would break dataset SHA-256 verification and VIS dev-truth parity), layer V2 state via:
   - Deterministic rule explanations & data-quality anomalies computed per member/visit (`rule_version`, `reason_summary`, `anomalies_json`).
   - Append-only `care_event` + `followup_task` tables updating effective follow-up status and driving the Member/Household Timeline.
   - `clinical_observation_override` (human-verified updates from OCR or manual entry) linked by `document_id` + `verifier_asha_id` + audit log.
   - `household_location` + `daily_route_plan` operating purely over `(household_id, village, lat, lng, priority_tier)` without changing VIS clinical scores.
3. **Zero-LLM Execution Guarantee:** Features 1, 2, 3 (candidate parsing), and 4 execute with zero LLM calls, zero ONNX model loads, and near-zero latency (`< 50 ms`).

---

## 11. Planned New Files & Modules *(To Be Created Only in Phase 1+)*

- **Vidwan (Data/Storage/Sync):**
  - `FULL_CODE/frontend/src/data_engine/prioritizationExplain.ts` (explainable reason builder, missing/conflicting value flags, rule version constants)
  - `FULL_CODE/frontend/src/storage/followupTaskService.ts` (or methods in `offlineDataService.ts` for tasks, reschedules, timelines, events)
  - `FULL_CODE/frontend/src/storage/documentAuditService.ts` (document metadata, verification state machine, verified observation persistence)
  - `FULL_CODE/frontend/src/data_engine/routePlanner.ts` (Haversine proximity, village/spatial grouping, P1-locked nearest-neighbor + 2-opt optimizer, unlocated-household fallback)
- **Akhil (Deterministic OCR Field Parser & Optional Document Pre-Check):**
  - `FULL_CODE/frontend/src/utils/ocrFieldExtractor.ts` *(pure deterministic parser for BP, Hb, RBS, ANC/MUAC measurements & dates + field confidence scoring)*
- **Rajeev (Native Android & UI):**
  - `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineOcrPlugin.java` *(offline ML Kit or Tesseract OCR over local image URI, zero cloud calls)*
  - `FULL_CODE/frontend/src/services/ocr/offlineOcrService.ts`
  - `FULL_CODE/frontend/src/services/notifications/localReminderService.ts`
  - `FULL_CODE/frontend/src/components/household/MemberTimeline.tsx`, `FollowupTaskModal.tsx`
  - `FULL_CODE/frontend/src/components/documents/DocumentScanReviewModal.tsx`
  - `FULL_CODE/frontend/src/roles/asha/RoutePlannerPage.tsx` (or segmented Map/Route subview inside `VisitListPage.tsx`)

---

## 12. Existing Files Likely to Require Modification *(Phase 1+)*

- `FULL_CODE/frontend/src/types/domain.ts` (V2 DTOs: explanations, data quality flags, `FollowupTaskOut`, `CareEventOut`, `ScannedDocumentOut`, `RouteStopOut`)
- `FULL_CODE/frontend/src/storage/schema.ts` + `sqliteDriver.ts` (additive Migration v5+ tables, expanded `sync_queue` operation types carefully handled via migration-safe table rebuild or companion outbox)
- `FULL_CODE/frontend/src/storage/offlineDataService.ts` & `syncEngine.ts`
- `FULL_CODE/api/visit_routes.py` & `FULL_CODE/api/sync_store.py` (new idempotent V2 sync operation handlers: `followup_task_upsert`, `document_verification_audit`, `household_location_update`)
- `FULL_CODE/frontend/src/roles/asha/VisitListPage.tsx`, `HouseholdDetailsPage.tsx`, `ProfilePage.tsx`
- `FULL_CODE/frontend/package.json`, `AndroidManifest.xml`, `MainActivity.java`, `build.gradle` (when adding Camera / LocalNotifications / Offline OCR / Geo dependencies)

---

## 13. Database Migration Requirements

Notice in `schema.ts` line 212 that `sync_queue` currently enforces a strict SQLite column constraint:
`CHECK (operation_type IN ('visit_completion', 'alert_status_update', 'followup_note'))`
And on Android, existing user databases may already be at schema v1, v2, v3, or v4. Therefore:
1. **Never delete or reset existing SQLite databases.** Keep v1–v4 untouched.
2. **Migration v5 (Feature 1 & 2):**
   - `ADD COLUMN` via idempotent `applyColumnMigrations()` for `visit` (`rule_version TEXT`, `explanation_json TEXT`, `data_quality_flags_json TEXT`).
   - Create `followup_task`, `care_event`, and `reminder_schedule` tables.
   - To support V2 sync operations (`followup_task_upsert`, `document_audit`, `location_tag`) **without risking `sync_queue` loss**, either:
     - **Option A (safest zero-touch on `sync_queue`):** Rebuild `sync_queue` inside a single SQLite transaction (`CREATE sync_queue_v5` -> `INSERT INTO sync_queue_v5 SELECT * FROM sync_queue` -> `DROP sync_queue` -> `ALTER RENAME`), verified in `sqliteMigrations.test.ts` across v1/v3/v4 upgrades with pending rows; OR
     - **Option B:** Introduce a clean V2 typed `sync_outbox_v2` / omit the `CHECK` constraint during transactional rebuild once.
3. **Migration v6 (Feature 3):** Create `scanned_document` (`document_id`, `household_id`, `member_id`, `asha_id`, `doc_type`, `image_rel_path`, `image_sha256`, `raw_ocr_text`, `raw_ocr_json`, `verification_status`, `captured_at`) and `document_extraction_audit` / `verified_observation`.
4. **Migration v7 (Feature 4):** Create `household_location` (`household_id`, `latitude`, `longitude`, `accuracy_m`, `coord_source`, `coord_status`, `captured_by_asha_id`, `updated_at`) and `daily_route_plan` (`plan_date`, `asha_id`, `ordered_stops_json`, `updated_at`).

---

## 14. Dependency & Licensing Assessment (Android APK Footprint Impact)

Existing `app-debug.apk` is already **`1,159,355,200` bytes (`~1.08 GiB`)** due to `921.49 MiB` AI models + `121.91 MiB` Vosk model. Low-end device storage and RAM constraints require minimizing V2 binary weight:

| Capability | Candidate Library / Plugin | Size Impact | License / Offline Safety |
|---|---|---|---|
| **Local Reminders** | `@capacitor/local-notifications` | `< 100 KB` | MIT; 100% offline; needs `POST_NOTIFICATIONS` permission on Android 13+ |
| **Camera Capture** | `@capacitor/camera` (with `FileProvider` private storage) | `< 150 KB` | MIT; 100% offline; uses existing `<provider>` in `AndroidManifest.xml` |
| **Offline OCR** | **Recommended:** Bundled Android Google ML Kit Text Recognition (`com.google.mlkit:text-recognition` ~3–5 MB Latin/English printed text + numbers; **avoid** unbundled Play-Services model download because offline phones cannot fetch it!) <br> *Alt:* Tesseract `tess-two` (`~15–25 MB` with traineddata) | `~4–15 MB` | ML Kit (Google APIs Terms, free on-device); Tesseract (Apache 2.0) — must verify Hindi/Telugu printed script needs vs English clinical cards (BP/Hb/ANC numbers) |
| **GPS Coordinate Tagging** | `@capacitor/geolocation` | `< 100 KB` | MIT; works offline via GPS satellite fix (slow indoors -> allow manual village/landmark fallback + accuracy threshold badge) |
| **Offline Map Display** | `maplibre-gl` (Apache 2.0) or `leaflet` (BSD-2) + local vector `PMTiles` / `MBTiles` served from app assets or `filesDir` | Engine `~0.5–1 MB`; Region tiles `~5–40 MB` for Chandrapuri area; World/State tiles too large (`>500 MB`) | OpenStreetMap data = **ODbL** (requires attribution). Must pre-generate/bundle small target-block extract or provide schematic vector village cluster map fallback when tiles are unavailable |

---

## 15. Testing Plan (V2 Additions + Zero-Regression Checks)

1. **VIS & Safety Non-Regression (Mandatory Every Phase):**
   - `python -m pytest tests -q` (`320`+ tests)
   - `python -m scripts.danger_dev_check` (`10/10` recall, `0%` false escalation)
   - `python -m scripts.validate_phase5` (`39/39` dev truth, `346` parity rows)
   - `npm test` (`vitest run`: `7`+ files, `28`+ tests) & `tsc --noEmit`
2. **Feature-Specific Tests:**
   - **Feature 1:** Determinism tests for explanation strings, rule-version tags, missing/corrupt date flags (`00/00/0000`, swapped BP `90/140`), and verification that rules_bundle UNAPPROVED warning remains surfaced cleanly.
   - **Feature 2:** `sql.js` migration v5 upgrade tests (preserving v1–v4 rows + pending sync items), task creation -> overdue detection -> reschedule -> completion timeline event ordering -> FastAPI idempotent sync & conflict tests.
   - **Feature 3:** Synthetic prescription/ANC-card OCR text fixtures -> candidate extraction confidence thresholds -> mandatory human-edit test verifying unconfirmed OCR **cannot** enter verified observations or alter VIS until authorized ASHA saves.
   - **Feature 4:** Route planner tests proving P1 high-risk households are **never** reordered below P2/P3 regardless of distance, manual reorder persistence across reloads, and safe handling when `100%` of households lack coordinates (`unmapped` list fallback).
3. **Physical Device Gate (ADB Required):** Verify APK startup time, memory (`dumpsys meminfo`), OCR latency, camera/storage permissions, local notification trigger, and Airplane Mode persistence on a real Android phone.

---

## 16. Risk Register (Ranked)

| Rank | Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|---|
| **1 (Critical)** | Clinical rules still marked `UNAPPROVED_DRAFT` (`APPROVED_BY=""`) | V2 prioritization or OCR flags could be mistaken for approved clinical authority | **High (Current State)** | Preserve approval gates verbatim; surface explicit *"Draft / Unapproved Rules — Clinician Assist Only"* status; require human confirmation before saving any extracted value. |
| **2 (High)** | Android RAM / APK storage exhaustion on 2–3 GB devices (`1.08 GiB` APK + `921 MiB` AI unpack + camera/OCR bitmaps) | OutOfMemoryError crash if ML Kit OCR + Qwen + Vosk run simultaneously | **High** | Downsample captured images (`max 1600px`) before OCR and recycle `Bitmap` immediately; never instantiate OCR inside `SwasthyaAi` process lifecycle simultaneously with LLM generation; keep Features 1–4 100% LLM-free. |
| **3 (High)** | SQLite schema migration regression wiping or blocking real user data on existing devices | Data loss of queued visits/notes on APK upgrade | **Medium** | Strict additive migrations + transactional rebuild tested across empty, v1, v2, v3, v4, and interrupted DB scenarios before any native sync. |
| **4 (High)** | Offline map tiles / GPS unavailable or unlicensed for target block | Blank map screen in rural field / Play Store or OSM attribution violation | **High** | Default to village-level deterministic grouping + proximity list + "Unverified Location" bucket; ship OSM ODbL attribution; gracefully fall back from map tiles to clear cluster/stop cards offline. |
| **5 (Medium)** | OCR misreading handwritten ANC/PHC slips (`Hb: 6.2` -> `8.2` or `BP: 140/90` -> `110/90`) | Dangerous false reassurance or missed escalation | **High** | Enforce mandatory "Verify Every Field" UI step with visual crop/zoom + confidence colors; reject auto-save; preserve raw image + audit log. |
| **6 (Medium)** | Sync conflicts when two updates touch the same task/note offline | Silent overwrite of clinical/visit completion records | **Medium** | Preserve existing `operation_id` idempotency + timestamp conflict state + surface explicit conflict resolution UI rather than silent overwrite. |
| **7 (Low-Med)** | Route optimizer reordering urgent `P1` visit behind nearby `P3` visit | Delayed newborn/HRP visit | **Medium** | Enforce strict Priority Tier partitioning (`P1` stops routed first, then `P2`, then `P3`) in `routePlanner.ts` with regression test assertions. |

---

## 17. Sequential Implementation Roadmap (Dependency-Safe)

1. **Phase 1 — Foundation & Feature 1 + Feature 2 Schema/Service Core (No External Data Needed):**
   - Explainable VIS rule reasons, `rule_version` attribution, missing/conflicting field flags (`cleaner.ts` + `offlineDataService.ts`).
   - SQLite v5 migration (`followup_task`, `care_event`), timeline aggregation, rescheduling, and FastAPI sync extensions + tests.
2. **Phase 2 — Feature 2 UI & Offline Reminders:**
   - Unified Household/Member Timeline UI, Task create/complete/reschedule UI, `@capacitor/local-notifications` offline scheduler (optional toggle on low-end Android).
3. **Phase 3 — Feature 3 Offline Document Scanning & Verified Extraction:**
   - Decide Android OCR library (`ML Kit bundled` vs `Tesseract`), build Camera capture -> private storage -> offline OCR -> confidence-scored candidate extraction -> mandatory human review modal -> SQLite v6 + FastAPI document audit sync.
4. **Phase 4 — Feature 4 Geographic Household Visit Planning (Requires Geo Decision):**
   - Approve synthetic Chandrapuri GPS seeding + field ASHA GPS tagging policy + offline tile packaging.
   - SQLite v7 (`household_location`, `daily_route_plan`), deterministic P1-locked route optimizer, manual stop adjustments, offline map view with unmapped fallback.

---

## 18. Exact Phase 1 Starting Tasks (Awaiting Approval)

Before writing any code, confirm **Phase 1 Go/No-Go** and these two decisions:
1. **Sync Queue Schema Strategy:** Approve transactional `sync_queue` expansion in Migration v5 to permit V2 sync operation types (`followup_task_upsert`, `document_audit`, `location_tag`).
2. **Geo Seed & Clinical Review Policy:** Confirm whether Phase 4 should include generated synthetic GPS coordinates for Chandrapuri's 6 villages for demo testing alongside field ASHA GPS tagging, and designate the human reviewer for `rules_bundle.json` / `danger_rules.py` / `scope.py` sign-off.

*(Upon Phase 1 approval, Task 1.1 is extending `cleaner.ts` / `rules.ts` with deterministic `reason_summary`, `rule_version`, and `data_quality_flags` plus Vitest unit tests — zero edits to AI rules or VIS outputs.)*
