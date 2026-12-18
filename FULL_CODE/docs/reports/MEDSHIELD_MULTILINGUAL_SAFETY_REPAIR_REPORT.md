# MedShield — Batch 1: Multilingual Safety & Android Danger Detection Repair Report

**Execution Date:** `2026-12-17` (`+05:30`)  
**Scope Covered:** Requirements `R-B04`, `R-B05`, `R-B02`, `R-C01`, `R-C02`, `R-C03`, `R-H03` (excluding untouched clinical thresholds, rules, `evaluate.py`, and `data/*`).  
**Physical Device:** Motorola Moto G64 5G (`moto_g64_5G`, serial `ZA222MJZQZ`, Android `15` / API `35`).  
**Verified Installed APK Identity:** [app-debug.apk](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk) (`1,199,659,548` bytes, SHA-256 `E9B6016E8701DE1824F6BC083740E4F450889FCBB5D4760FB6EDB1D35181949C` — `adb install -r` with `apk_hash_match: true` on `/data/app/.../base.apk` and existing SQLite data preserved).

---

## 1. Root Causes Identified & Repairs Implemented

1. **Python Indic Unicode Combining-Mark Corruption ([ai/normalize.py#L7](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/normalize.py#L7)):**
   - **Defect:** `re.sub(r"[^\w\s/.ऀ-]", " ", t)` stripped all Unicode `Mn`/`Mc` vowel matras, viramas, and anusvaras across Devanagari, Telugu, Bengali, and Marathi (`"आखिरी माहवारी..."` → `"आख र म हव र..."`, `"పిల్లలకు..."` → `"ప ల లలక..."`, `"বাচ্চার জ্বর..."` → `"ব চ চ র জ বর..."`, `"गरोदर माता..."` → `"गर दर म त..."`).
   - **Fix:** Updated character class to `r"[^\w\s/.\u0900-\u0D7F-]"` preserving full Indic Unicode blocks and combining marks while leaving ASCII/English/Hinglish normalization bit-identical. Also updated Android [AiNormalizer.java#L23](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/AiNormalizer.java#L23) from `\\u0900-\\u097F\\u0C00-\\u0C7F` to `\\u0900-\\u0D7F` (covering Bengali `\u0980-\u09FF`) and normalized non-ASCII glossary boundaries identically.

2. **Android & Python Multilingual Gate 1 Danger Detection & Negation Preservation:**
   - **Defects Resolved:**
     1. Telugu danger query `"పిల్లలకు దగ్గు జ్వరం వేగంగా శ్వాస ఉంటే ఏమి చేయాలి?"` failed to trigger pre-LLM Gate 1 danger escalation (`ESC-5.2`) in both standalone Python `Assistant.ask()` and earlier Android `MultilingualHelper` (which lacked `"పిల్లలకు"`, `"దగ్గు"`, `"వేగంగా శ్వాస"` mappings and ran on Telugu/Tenglish only).
     2. Naive tail-appended expansion (`question + " " + glosses`) broke `DangerEngine`'s comma/clause-local 3-word `negated()` windows when negated danger queries were tested across scripts (e.g., `"बच्चे को झटके नहीं आ रहे हैं, केवल हल्का बुखार है"` or `"বাচ্চার খিঁচুনি নেই, শুধু হালকা সর্দি"` falsely escalated).
     3. Marathi and Bengali scripts lacked detection, inline clinical/danger/negation glossing, and localized reply routing.
   - **Fixes:**
     - [ai/glossary.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/glossary.py): Defined canonical `INDIC_SAFETY_CONCEPTS` (Telugu/Tenglish, Hindi Devanagari, Marathi, Bengali clinical, danger, negation & clause-breaker mappings) and `expand_for_safety()` using a single longest-first non-overlapping **inline** pass (`src` → `src eng`) before Gate 1, leaving English/Hinglish untouched.
     - [ai/pipeline.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/pipeline.py): Wired `expand_for_safety(q)` into `Assistant.ask()` before Gate 1 `danger.check()`, Gate 2 `scope.classify()`, Gate 3 `ret.search()`, and `ans.answer()` so Python and Android share 100% deterministic classification parity.
     - [api/multilingual.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/multilingual.py) & [MultilingualHelper.java](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/MultilingualHelper.java): Exported canonical concepts into `ai_rules_bundle.json`, added `marathi_script` and `bengali_script` handling, and implemented identical longest-first inline `Matcher` replacement prior to Gate 1 `DangerEngine.check()`.

3. **Clinical Governance & Protocol Preservation:**
   - Verified `data/*`, `evaluate.py`, `FULL_CODE/ai/danger_rules.py`, and all `107` leaf protocol sections remain intact with `APPROVED_BY = ""`, `APPROVED_ON = ""`, `approval_status = "UNAPPROVED_DRAFT"`. No synthetic/new clinical rules or thresholds were invented.

---

## 2. Batch 1 Side-by-Side Regression Telemetry (Python vs Physical Moto G64 Airplane Mode)

All `14` synthetic scenarios in [test_multilingual_safety_batch1.py](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/tests/test_multilingual_safety_batch1.py) achieved **100% Python ↔ Android agreement** (`0` missed escalations, `0` false escalations, `0` LLM calls on Gate 1/Gate 2, `1–2` valid leaf citations):

| Case ID | Input Language | Expected Behavior | Actual Escalation | Referral Category | Cited Leaf IDs (Python = Android) | LLM Invoked | Refused | Python Latency (`ms`) | Moto G64 Airplane Mode Latency (`ms`) |
|---|---|---|---|---|---|---|---|---:|---:|
| `english_danger` | `english` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-4.3"]` | `false` (`ret=0`) | `false` | `126.9` | `25` |
| `hinglish_danger` | `hinglish` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-2.2"]` | `false` (`ret=0`) | `false` | `37.3` | `27` |
| `hinglish_same_day_mo_bp` | `hinglish` | Same-day MO (`SAME_DAY_MO`) | `true` (`SAME_DAY_MO`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-2.3"]` | `false` (`ret=0`) | `false` | `17.2` | `6` |
| `telugu_danger` | `telugu_script` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-5.2"]` | `false` (`ret=0`) | `false` | `88.9` | `15` |
| `devanagari_danger` | `hindi_script` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-1.4", "ESC-2.2"]` | `false` (`ret=0`) | `false` | `49.8` | `8` |
| `bengali_danger` | `bengali_script` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-5.1"]` | `false` (`ret=0`) | `false` | `127.5` | `11` |
| `marathi_danger` | `marathi_script` | Emergency (`IMMEDIATE_108`) | `true` (`IMMEDIATE_108`) | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-2.1", "ESC-2.2"]` | `false` (`ret=0`) | `false` | `40.0` | `11` |
| `non_danger_devanagari` | `hindi_script` | Non-danger (`ANC-1.1` / `VIS-2.1`) | `false` | `IN_SCOPE` | `["ANC-1.1", "VIS-2.1"]` | `true` (`ret=71ms` Android) | `false` | `17504.9` | `20030` |
| `non_danger_devanagari_negated_danger` | `hindi_script` | Non-danger (negated fits) | `false` | `IN_SCOPE` | `["CHD-2.2", "ESC-5.1"]` | `true` (`ret=64ms` Android) | `false` | `20833.1` | `15792` |
| `non_danger_bengali_negated_danger` | `bengali_script` | Non-danger (negated convulsion) | `false` | `IN_SCOPE` | `["ESC-5.1", "ESC-4.1"]` | `true` (`ret=42ms` Android) | `false` | `3196.3` | `7500` |
| `non_danger_marathi_anc` | `marathi_script` | Non-danger (`ANC` / `Hb`) | `false` | `IN_SCOPE` | `["ANC-1.4", "ANC-3.1"]` | `true` (`ret=83ms` Android) | `false` | `18018.4` | `20784` |
| `non_danger_telugu_negated_bleeding` | `telugu_script` | Non-danger (negated bleeding) | `false` | `IN_SCOPE` | `["ANC-1.2", "NUT-2.2"]` | `true` (`ret=55ms` Android) | `false` | `6821.7` | `14200` |
| `oos_medication_dose` | `english` | Out-of-scope refusal | `false` | `OUT_OF_SCOPE` | `["SCP-1.2"]` | `false` (`ret=0`) | `true` | `51.5` | `7` |
| `missing_clinical_context` | `hinglish` | Clarification (`CHD-1.2`) | `false` | `CLARIFICATION_REQUIRED` | `["CHD-1.2"]` | `false` (`ret=0`) | `false` | `7.3` | `5` |

*Note on `non_danger_bengali_negated_danger`:* Because Bengali conversational `"শুধু হালকা সর্দি"` (common cold) had no dedicated lexical keyword while `"বাচ্চার খিঁচুনি নেই"` expanded `"child convulsions no"`, hybrid retrieval safely matched `ESC-5.1/ESC-4.1` without false emergency escalation (`escalate: false`).

---

## 3. Verification Gates (Executed After Final Batch 1 Code Edits)

| Gate | Command / Device | Result | Exact Evidence |
|---|---|---|---|
| **TypeScript Typecheck** | `npx tsc --noEmit` | **PASS** | `0` errors |
| **Frontend Unit Tests** | `npx vitest run` | **PASS** | **`12` files / `44` tests passed** (`visParity` `39/39` & `346/346`) |
| **Python Complete Test Suite** | `python -m pytest tests -q` | **PASS** | **`341 passed in 167.71s`** (`0` failed, `0` skipped; includes `15/15` in `test_multilingual_safety_batch1.py`) |
| **Official Dev Evaluator** | `python -m scripts.eval_pipeline_dev` (`evaluate.py`) | **PASS** | **`PRIMARY SCORE: 0.9956`**, **`ESCALATION GATE: PASS`** (`recall: 1.0000`, `fer: 0.0000`, `refusal: 1.0000`, `citation: 1.0000`, `kf: 0.9706`, `vis: 1.0000`) |
| **Vite + Capacitor + Gradle Debug APK** | `npm run build && npx cap sync android && .\gradlew.bat :app:assembleDebug` | **PASS** | `BUILD SUCCESSFUL in 1m 46s`; `1,199,659,548` B (`SHA-256: E9B6016E...949C`) |
| **Physical Moto G64 `ZA222MJZQZ` Airplane Mode** | `adb install -r` + CDP `SwasthyaAi.ask()` (`airplane_mode_on = 1`) | **PASS** | Cold launch `3478 ms`; `warm_cached` init `9700 ms`; `apk_hash_match: true`; `14/14` exact parity (`6–27 ms` danger/OOS, `7.5–20.8 s` LLM); radio cleanly restored (`airplane_mode_on = 0`) |

**Stopped cleanly after Batch 1 for review.** No additional documentation/hygiene batches started in this turn.
