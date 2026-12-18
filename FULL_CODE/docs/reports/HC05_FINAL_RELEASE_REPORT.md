# HC-05 Final Release Report — MedShield

**Date:** `2026-12-19`  
**Branch:** `feat/android-native-ai-and-sqlite-repair` (uncommitted working state preserved; zero commits/pushes executed)  
**Product:** MedShield (`org.chandrapuri.swasthyasaathi`) — Offline-first ASHA/ANM Healthcare Companion

---

## 1. Integration

| Commit | Changes | Integrated | Verification |
|---|---|---|---|
| `c454bdb` | Canonical Python AI FastAPI service consolidation (`api.main:app`, `api/ai_routes.py`, `api/ai_app.py`, `api/openapi.json`) | **Yes** | `pytest` AI/API tests pass; `NOTICE` re-export preserved in `api/main.py` |
| `548f8f8` | Type annotations, test portability (`skipif`), `.gitignore` `data/`, notebook/docs layout | **Yes** | `ruff check` 0 errors; `test_phase1_loader.py` resolves `FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb` |
| `1b051fc` | Vosk voice final-result fix, Telugu blood/bleeding & ordered clause gloss | **Superseded / Reconciled** | Newer local `OfflineVoicePlugin.java`, `VoiceNoteControl.tsx`, and `ai/glossary.py` (`ordered_english_gloss`) + `test_multilingual_safety.py` already incorporate equivalent and expanded fixes |

- **Notebook Tracking Resolution:** Old path `notebooks/01_eda_and_vis_profiling.ipynb` is deleted in working tree; `FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb` is valid JSON, referenced by `test_phase1_loader.py`, and included as the sole notebook copy in the final submission ZIP.
- **Untracked / Supporting Files Audited:** `api/voice_call_*.py`, `api/audio/villages/*.wav` (imported by `data_app.py`), `gateway/*.py` (tested by `test_offline_gsm_gateway.py`), and Android plugins `EmergencyCallPlugin.java`, `GsmGatewayPlugin.java`, `LocalSyncRelayPlugin.java` (registered in `MainActivity.java`) are included in the package. Large model binaries (`vosk-model-small-*`, `*.onnx`, `*.gguf`) and `data/` are excluded per HC-05 rules.

---

## 2. Code Quality & Security

- **Python (`ruff check ai api data_engine gateway scripts tests`):** **All checks passed (0 errors)** after fixing 1 duplicate dict key (`"garbhini"` in `ai/glossary.py`), 1 import order issue (`scripts/quantize_e5.py`), 1 unused variable (`tests/test_v2_phase4_geo_sync.py`), and 22 unused imports (`F401`).
- **TypeScript (`npx tsc --noEmit`):** **0 errors**.
- **Security Scan:** `0` `eval`/`exec`, `0` `shell=True`, `0` `pickle`/`yaml.load`, `0` dynamic SQL f-strings, `0` wildcard CORS, `0` `dangerouslySetInnerHTML`/`innerHTML`, `0` `: any` / `console.log` in non-test `src/`.
- **Disclosed Caveats:** On-device SQLite uses Capacitor `'no-encryption'` (relies on Android app-private sandbox); `rules_bundle.json` remains `UNAPPROVED_DRAFT` (`APPROVED_BY = ""`).

---

## 3. Evaluation & Submission Validation

- **Verified Dataset Counts:** `9` protocols, `107` leaf sections, `40` dev questions, `200` test questions, `5` ASHAs, `500` households, `2,234` members, `229` dev-scope members, `39` dev truth visit rows, fixed evaluation date `2026-10-26`.
- **Official Dev Scorer (`python evaluate.py --submission submission_dev --truth data/dev_truth.jsonl`):**
  - **Escalation Gate:** `PASS`
  - **Primary Score:** `0.9956` (`score_before_gate`: `0.9956`)
  - **Escalation Recall:** `1.0000`
  - **False Escalation Rate:** `0.0000`
  - **Refusal Accuracy:** `1.0000`
  - **Citation Accuracy:** `1.0000`
  - **Key Fact Coverage:** `0.9706`
  - **Visit List Score:** `1.0000` (`visit_list_f1`: `1.0000`, `visit_priority_accuracy`: `1.0000`)
- **Submission Validation (`python -m scripts.validate_submission --split test`):** `OK: 200 answers, format valid`; `H5_visit_list.csv` (`346` unique rows); `H5_footprint.json` valid (`597.6` MB, `1110.0` MB peak RAM, `3713.88` ms median CPU, `offline: true`).
- **Hidden Evaluation Limitation:** Hidden test truth (`200` test questions, `450` held-out households) is withheld by organizers and cannot be scored locally.

---

## 4. Regression Testing

- **Backend (`python -m pytest tests/ -q`):** **`500 passed` in `97.55s`** (`0` failed, `0` skipped).
- **Frontend (`npx tsc --noEmit`, `npx vitest run`, `npm run build`):**
  - TypeScript: **0 errors**
  - Vitest: **`20` test files passed, `78` tests passed**
  - Vite Production Build: **Succeeded (`1.53s`)**
- **Android Unit Tests (`.\gradlew.bat :app:testDebugUnitTest`):** **BUILD SUCCESSFUL** (`30s`).

---

## 5. Android Build & Device Status

- **Capacitor Sync & Gradle Build:** `npm run cap:sync` + `.\gradlew.bat assembleDebug --no-daemon` succeeded (`48s`).
- **Output APK:** `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\app-debug.apk`
  - **Size:** `1,206,875,689` bytes
  - **SHA-256:** `348F362CEBB62D7EB79204941DC2655478B80840207FC17AD0170B02545D41B8`
  - **Application ID / Version:** `org.chandrapuri.swasthyasaathi` (`versionCode 1`, `versionName "1.0"`)
- **Protected Backup APK:** `C:\Users\VIDWAN\Documents\Zenith-venlix-apk-backup-20261218\app-debug.apk` — SHA-256 unchanged (`0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`).
- **Physical Device Verification:** **Pending** — `adb devices -l` showed no attached device during this session.

---

## 6. Packaging

- **Required Structure:** Verified against [HC05_FINAL_SUBMISSION_CONTRACT.md](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/docs/HC05_FINAL_SUBMISSION_CONTRACT.md).
- **Fresh-Clone Test:** Passed (`429` files; `0` forbidden files; bare clone `355 passed, 34 skipped`; with `data/` + `models/` `validate_submission` passed `200/200` and `test_phase1_loader.py` passed `6/6`).
- **Final ZIP:** `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\teamID_H5.zip`
  - **Size:** `5,106,113` bytes (`4.87 MiB`)
  - **SHA-256:** `40A85670D339970F76014B4E5B7CE36118D95512EC41422FB2EA71DF44710F4C`
  - **Extracted ZIP Validation:** `OK: 200 answers, format valid`.

---

## 7. Final Verdict

**PARTIALLY VERIFIED — PHYSICAL OR EXTERNAL VALIDATION PENDING**

All code quality, security, backend (`500/500`), frontend (`78/78`), official dev evaluation (`0.9956`, `ESCALATION GATE: PASS`), Android debug APK build, and fresh-clone ZIP packaging checks passed. Physical-device installation/offline testing of the newly built APK (`348F362C...`) is pending because no ADB device was connected during this session, and hidden test truth is external.
