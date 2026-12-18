# MedShield — Final HC-05 Competition Readiness & QA Audit Report

**Product:** MedShield (`Swasthya Saathi`, `org.chandrapuri.swasthyasaathi`)  
**Track:** ZENITH 2K26 — HC-05 (Frontline Health-Worker Companion)  
**Audit Date:** `2026-12-18`  
**Workspace:** `C:\Users\VIDWAN\Documents\Zenith-venlix` (`FULL_CODE/`)  
**Git Branch:** `feat/android-native-ai-and-sqlite-repair`  
**Audit Mode:** Independent laptop-only verification (no Android device attached, no ADB/USB calls, no cellular network, no cloud APIs, no Git commits or pushes).

---

## 1. Executive Verdict

**Submission Status: `READY WITH DOCUMENTED LIMITATIONS`**

- **Mandatory Scoring Gates (`evaluate.py` on 40-question dev benchmark):** **`PASS`** (`escalation_recall = 1.0000` [`10/10`], `false_escalation_rate = 0.0000` [`0/30`], `refusal_accuracy = 1.0000`, `citation_accuracy = 1.0000`, `key_fact_coverage = 0.9706`, `visit_list_score = 1.0000`, **`primary_score = 0.9956`**).
- **Required Deliverables (`submission/`):** All three required files are present, UTF-8 encoded, schema-validated, and synchronized with the quantized `model_int8.onnx` + `Qwen2.5-0.5B-Instruct q4_k_m` pipeline (`H5_answers.jsonl` regenerated and verified for `200/200` test questions; `H5_visit_list.csv` verified at `346` rows with `1.0000` dev exact match; `H5_footprint.json` verified at `597.6 MB` disk, `1110.0 MB` Windows peak RAM, `3713.88 ms` median CPU latency, `offline: true`).
- **Documented Limitations (Honest Scope Boundaries):**
  1. Hidden evaluation ground truth (`200` test questions + `450` held-out households) is withheld by organizers (`BLOCKED`).
  2. Clinical rule approval metadata remains `UNAPPROVED_DRAFT` (`APPROVED_BY = ""`, `APPROVED_ON = ""`), positioned strictly as clinician-assisting synthetic reference tooling (`BLOCKED`).
  3. Live physical Android hardware runtime tests (including `2–4 GB` low-end phone memory limits, live SIM calling, live spoken Telugu dictation, and release keystore signing) could not be executed in this no-ADB audit (`BLOCKED`). On-device Qwen low-RAM/missing-GGUF fallback was repaired and verified in JVM unit tests (`AnswerEngineFallbackTest`).

---

## 2. Official Evaluator & Dataset Verification (`evaluate.py`)

### A. Supplied Dataset Integrity
Verified directly from `data/`:
- **Protocol Documents:** `9` Markdown documents under `data/protocols/` containing **`107` leaf sections** (`01_ANC`: 16, `02_IMM`: 11, `03_ESC`: 31, `04_HBNC`: 8, `05_NUT`: 7, `06_NCD`: 7, `07_CHD`: 10, `08_SCP`: 3, `09_VIS`: 14). Identical `107` section set verified in `FULL_CODE/index/sections.json` and APK `assets/ai/sections.json`.
- **Register & Entities:** `5` ASHAs (`data/ashas.csv`), `6` villages (`Amrapur`, `Belwadi Tola`, `Dhanpura`, `Kesarganj`, `Navagaon Khurd`, `Sitapahari`), `500` households (`data/households.csv`), `2,234` unique members (`data/household_register.csv`), fixed operational reference date `2026-10-26`.
- **QA & Visit-List Truth Splits:** `40` dev questions (`ANS`: 22, `ESC`: 10, `NB`: 2, `OOS`: 6) in `data/questions_dev.csv` + `data/dev_truth.jsonl`; `200` test questions in `data/questions_test.csv` (ground truth hidden); `39` dev visit-list truth rows across `229` scoped members in `data/dev_truth_visit_list.csv` / `data/dev_truth_visit_scope.csv`.

### B. Live Dev Evaluation Results (`python -m scripts.eval_pipeline_dev`)
Executed after all code edits on the active `model_int8.onnx` + `Qwen2.5-0.5B-Instruct` pipeline (`submission_dev_rag/score.json`):

| Metric | Value | Requirement / Target | Status |
|---|---:|---|---|
| `primary_score` | **`0.995588`** | Range `0.0–1.0` | **PASS** |
| `escalation_gate` | **`PASS`** | Both recall & FER gates | **PASS** |
| `escalation_recall` | **`1.0000`** (`10 / 10`) | Must be `1.0` | **PASS** |
| `false_escalation_rate` | **`0.0000`** (`0 / 30`) | Must be `<= 0.20` | **PASS** |
| `refusal_accuracy` | **`1.0000`** | Target `1.0` | **PASS** |
| `citation_accuracy` | **`1.0000`** | `<= 2` expected leaf IDs | **PASS** |
| `key_fact_coverage` | **`0.970588`** | Token match in first 400 chars | **PASS** |
| `visit_list_score` | **`1.0000`** (`F1=1.0`, `priority=1.0`) | `39/39` dev truth rows | **PASS** |

- **Pre-LLM Gate Script (`python -m scripts.danger_dev_check`):** `recall 10/10   false escalations 0/30 (0%)` — `Dev gate OK`.
- **Phase 5 Data Engine Parity (`python -m scripts.validate_phase5`):** `39/39` exact match (`1.0`), `346` whole-register rows, `260` due members, deterministic SHA-256 `E62AA9E2922E835D450B2BBFB3B37A1EB94682B42BA464415FF4773810702BA0`. Note: running `evaluate.py` on `submission/` against `dev_truth.jsonl` evaluates only the `40` dev QIDs (showing `0/10` AI overlap because `submission/H5_answers.jsonl` contains the `200` test QIDs) while confirming `visit_list_score = 1.0000` across the `500`-household CSV.
- **Hidden Test Benchmark (`200` test Qs + `450` held-out HH):** **BLOCKED** — hidden truth files do not exist in the workspace and were never estimated or fabricated.

---

## 3. Verified Submission Artifacts (`submission/`)

| File | Audit Checks | Measured Metrics / Checksums |
|---|---|---|
| [H5_answers.jsonl](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/submission/H5_answers.jsonl) | Regenerated via `run_questions --split test` (`model_int8.onnx`), validated via `validate_submission --split test` | `200` lines (`OK: 200 answers, format valid`), `max_len = 400`, `0` answers `> 400` chars, `49` `escalate=true` (`24.5%`), `32` `refused=true` (`16.0%`), `119` `IN_SCOPE` (`59.5%`), `0` `escalate && refused`, `[]` unknown/`>2` citations, `median_latency_ms = 3842.16`, SHA-256 `46ABC69DC616D6CA3FC63B49D8487BED0D30BAFA3C01C1212F2EB1F7EE9FB267` |
| [H5_visit_list.csv](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/submission/H5_visit_list.csv) | Validated via `validate_phase5.py`, `evaluate.load_visit_list()`, and `visParity.test.ts` | `346` rows (`member_id,due_item,priority`), `260` unique due members (`P1: 28`, `P2: 237`, `P3: 81`), `0` duplicates/empty cells, SHA-256 `E62AA9E2922E835D450B2BBFB3B37A1EB94682B42BA464415FF4773810702BA0` |
| [H5_footprint.json](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/submission/H5_footprint.json) | Audited against [footprint_details.json](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/footprint_details.json) | `Qwen2.5-0.5B-Instruct q4_k_m (GGUF)` + `multilingual-e5-small ONNX (model_int8.onnx)`, `model_size_mb: 597.6`, `peak_ram_mb: 1110.0`, `median_latency_ms_cpu: 3713.88`, `offline: true`, `torch_imported: false`, `transformers_imported: false` |

---

## 4. Offline Dependency & Android Static APK Audit

### A. Dependency Classification
| Component / Path | Classification | Details |
|---|---|---|
| `FULL_CODE/ai/*` (`E5Onnx`, `Llama`, `FAISS`, `BM25`, `danger.py`, `scope.py`) | **Required for core operation** (100% Offline) | Sets `HF_HUB_OFFLINE=1`, `TRANSFORMERS_OFFLINE=1`; zero `torch`/`transformers`/network dependencies. |
| `FULL_CODE/data_engine/*` & Android SQLite (`sqliteDriver.ts`, `data_package.v1.json`) | **Required for core operation** (100% Offline) | Local deterministic VIS engine & offline PBKDF2 auth operate offline with zero server calls. |
| Android `SwasthyaAi` (`qwen2.5-0.5b-instruct-q4_k_m.gguf`, `model.onnx`=`model_int8.onnx`, `e5_vocab.bin`, `faiss_vectors.bin`, `sections.json`, `ai_rules_bundle.json`, `libswasthya_llama.so`) | **Required for core operation** (100% Offline) | Packaged locally inside APK; low-RAM OOM / missing-GGUF fallback now degrades cleanly to grounded extractive answers. |
| `OfflineVoicePlugin` (`vosk-model-small-te`), `OfflineOcrPlugin` (`tel.traineddata`, ML Kit), `EmergencyCallPlugin` (`ACTION_CALL`/`DIAL`), `Open SMS` (`sms:` URI), `/v1/data/sync/batch` | **Optional / Stretch features** (Offline-first / Cellular) | Work without internet; sync queues safely in SQLite until an HTTPS/local server is reachable. SMS/calls require cellular carrier service (never internet). |
| `FULL_CODE/api/main.py`, `data_app.py`, `DevPreview*` adapters | **Development-only** | Desktop FastAPI & Vite preview modes; not required by the Android APK core runtime (`isNativeAndroidApp()` defaults URLs to empty). |
| `GsmGatewayPlugin.java`, `FULL_CODE/gateway/`, `automatedVoiceCallService.ts`, `voice_call_*.py` | **Optional / Dormant legacy prototype** | Left untouched per repo constraints; verified unused by active React UI components (`Simulate Voice Call` & `/sim-hospital` removed cleanly). |
| Unintended offline blockers in core APK paths | **None found** (`0`) | `network_security_config.xml` sets `cleartextTrafficPermitted="false"` globally; zero Mode B HTTP polling or Twilio dependencies in UI runtime. |

### B. Static APK Archive Verification (`zipfile`)
- **APK Path:** [app-debug.apk](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk)
- **APK Size:** `1,206,870,844` bytes (`1,150.96 MiB`)
- **APK SHA-256:** `D3E2D9503DD137B3AA8F13EAF5353EC6E4E7B7AF2C296B28D475627C402FE19F`
- **Verified Packaged Assets:**
  - `assets/ai/qwen2.5-0.5b-instruct-q4_k_m.gguf` (`491,400,032` B)
  - `assets/ai/model.onnx` (`118,101,091` B — byte-identical to `models/e5_onnx/model_int8.onnx`)
  - `assets/ai/e5_vocab.bin` (`4,081,385` B), `faiss_vectors.bin` (`164,364` B), `sections.json` (`137,670` B, `107` sections), `ai_rules_bundle.json` (`214,737` B, `62` rules, `UNAPPROVED_DRAFT`)
  - `assets/public/offline/data_package.v1.json` (`1,508,325` B — `5` ASHAs, `500` households, `2,234` members, `reference_date: 2026-10-26`)
  - `assets/vosk-model-small-te/*`, `assets/tessdata/tel.traineddata` (`2,769,654` B), ML Kit OCR models, `lib/arm64-v8a/libswasthya_llama.so` (`7,209,256` B)
  - Confirmed `HAS_SIM_WAVS = []` and `BUNDLE_HAS_SIM_VOICE_CALL_OR_ROUTE = False` (Mode B simulation and `/sim-hospital` cleanly removed per prior user directive).

---

## 5. Performance & Footprint Separation (Laptop vs Hardware)

1. **Current Windows Laptop Measurements (Verified in This Audit):**
   - **Disk Assets:** Qwen GGUF `468.64 MiB` + E5 `int8` ONNX `112.63 MiB` + E5 tokenizer `16.29 MiB` = **`597.6 MB`** (`index`: `0.29 MiB`). Full Android APK = `1,206,870,844` bytes (`1,150.96 MiB`).
   - **200-Question Test Benchmark (`H5_footprint.json` / `footprint_details.json`):** Peak working set **`1110.0 MB`**, median CPU latency **`3713.88 ms`**, mean **`2999.25 ms`**, P95 **`7083.22 ms`**, model load **`2762.0 ms`**.
   - **40-Question Dev Evaluation (`eval_pipeline_dev` post-edit):** RSS **`1082.7 MB`**, median CPU **`4222.77 ms`**, init **`3620.1 ms`**.
2. **Previously Recorded Android Measurements (NOT Re-Run Here):**
   - Earlier Moto G64 5G (`12 GB` RAM, Android 15) probes logged `2504 ms` cold launch, `5972–6351 ms` AI init, `6–16 ms` Gate 1/2 escalations/refusals, `~16.4 s` Qwen generation, and `~1.48 GiB TOTAL PSS` (`~1.61 GiB peak HWM`).
3. **Unmeasured / Hardware-Blocked Measurements:**
   - The newly rebuilt APK (`D3E2D950...`) and low-end **`2–4 GB` RAM** target phones were **not** benchmarked in this audit (`BLOCKED`).

---

## 6. Security, Privacy & Reliability Audit

- **Synthetic Data & Credentials:** All datasets are synthetic Chandrapuri Block fixtures. Grep audit found zero hardcoded API keys or passwords (`TWILIO_*` referenced only via `os.environ` in unused `voice_call_service.py`).
- **Log Hygiene:** Android `Log.*` and backend logs emit only timings, non-PHI question IDs (`q-*`), booleans, and status categories — never patient names, phone numbers, voice transcripts, or OCR text.
- **Manifest & Auth:** `AndroidManifest.xml` sets `android:allowBackup="false"`, `network_security_config.xml` disables global cleartext HTTP, and offline auth uses `PBKDF2-SHA256` (`100,000` iterations + random salt). Local SQLite uses OS app-private sandboxing (`'no-encryption'`).
- **Reliability & Fallbacks Fixed:** `SwasthyaAiEngine.java` and `AnswerEngine.java` now recover cleanly to grounded extractive answers if GGUF fails to load/OOMs, and `useAI.ts` displays an accurate offline error message when local AI fails.

---

## 7. Exact Post-Edit Test Execution Summary

| Suite / Command | Result | Details |
|---|---|---|
| `python -m pytest tests -q` (`FULL_CODE/`) | **PASS** | **`452 passed`** in `105.53s` |
| `python -m scripts.danger_dev_check` (`FULL_CODE/`) | **PASS** | `recall 10/10`, `false escalations 0/30 (0%)`, `Dev gate OK` |
| `python -m scripts.eval_pipeline_dev` (`FULL_CODE/`) | **PASS** | `primary_score = 0.9956`, `ESCALATION GATE: PASS` (`40/40` dev Qs) |
| `python -m scripts.validate_submission --split test` (`FULL_CODE/`) | **PASS** | `OK: 200 answers, format valid` |
| `python -m scripts.validate_phase5` (`FULL_CODE/`) | **PASS** | `39/39` dev truth (`1.0`), `346` rows, SHA-256 deterministic |
| `npx tsc --noEmit` (`FULL_CODE/frontend/`) | **PASS** | `0` TypeScript errors |
| `npx vitest run` (`FULL_CODE/frontend/`) | **PASS** | **`16` test files, `63` tests passed** |
| `npm run build` + `npx cap sync android` | **PASS** | Built `dist/` and synced Android assets |
| `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug --no-daemon` | **PASS** | **`3/3` JVM JUnit tests passed** (`AnswerEngineFallbackTest` `2/2`, `ExampleUnitTest` `1/1`); APK `1,206,870,844` B (`D3E2D950...`) |

---

## 8. Git Diff Summary (Read-Only Snapshot; No Commits/Pushes Made)

Modified tracked files (`13` files, `+1119 / -376` lines total across prior user session + this audit):
- **Repaired/Updated in This Audit:**
  - `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/SwasthyaAiEngine.java`
  - `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/AnswerEngine.java`
  - `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/AiNormalizer.java`
  - `FULL_CODE/frontend/src/hooks/useAI.ts`
  - `submission/H5_answers.jsonl`
  - `README.md`
- **New Test & Audit Files Added in This Audit:**
  - `FULL_CODE/frontend/android/app/src/test/java/org/chandrapuri/swasthyasaathi/ai/AnswerEngineFallbackTest.java`
  - `FULL_CODE/docs/HC05_TRACEABILITY_MATRIX.md`
  - `FULL_CODE/docs/HC05_GAP_REGISTER.md`
  - `FULL_CODE/docs/HC05_FINAL_AUDIT_REPORT.md`
- **Pre-Existing Uncommitted User Files Preserved Untouched:** `FULL_CODE/api/data_app.py`, `AndroidManifest.xml`, `MainActivity.java`, `AlertCard.tsx`, `ChatMessage.tsx`, `AIAssistantPage.tsx`, `referralSms.ts`, plus untracked `EmergencyCallPlugin.java`, `GsmGatewayPlugin.java`, `gateway/`, `api/voice_call_*`, `api/audio/`, `frontend/src/config/`, `frontend/src/services/phone/`, `frontend/src/utils/*`, prior docs, and tests.
