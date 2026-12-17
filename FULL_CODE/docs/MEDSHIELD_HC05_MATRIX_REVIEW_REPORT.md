# MedShield — HC-05 Matrix Review & Read-Only Verification Report

**Review Date:** `2026-12-17` (`+05:30`)  
**Execution Mode:** Strictly Read-Only Verification Batch (`0` edits to source code, datasets, clinical rules, `evaluate.py`, `submission/`, `README.md`, Android configs, or Git history)  
**Updated Matrix Deliverable:** [MEDSHIELD_HC05_COMPLETE_REQUIREMENT_MATRIX.md](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/docs/MEDSHIELD_HC05_COMPLETE_REQUIREMENT_MATRIX.md)  
**Physical Hardware Inspected:** Motorola Moto G64 5G (`moto_g64_5G`, serial `ZA222MJZQZ`, Android `15` / API `35`), running currently installed APK SHA-256 `75AAA86480BD` (`1,199,659,548` bytes).

---

## 1. Tasks 1 & 2 — Indic Unicode Normalization, Retrieval vs Normalization, and Android Java vs Python Safety/Citation Verification (`R-B02`, `R-B03`, `R-B04`, `R-B05`)

### 1.1 Reproduced Indic Normalization Defect in Python (`FULL_CODE/ai/normalize.py#L7`)

`FULL_CODE/ai/normalize.py` line `7` runs `re.sub(r"[^\w\s/.ऀ-]", " ", t)`. Because `\u0900-` is an unclosed range literal and Python's `\w` excludes non-spacing/spacing combining marks (`Mn`/`Mc`), **every Indic vowel sign (matra), virama (`halant`), and anusvara is stripped**, breaking words into consonant syllables:

| Script / Language | Exact Input | Python `fold()` Output | Lost Combining Marks / Impact |
|---|---|---|---|
| **Devanagari (Hindi)** | `आखिरी माहवारी की तारीख पता नहीं हो तो क्या करें` | `आख र म हव र क त र ख पत नह ह त क य कर` | Strips `ि` (`U+093F`), `ी` (`U+0940`), `ा` (`U+093E`), `्` (`U+094D`), `ो` (`U+094B`), `ं` (`U+0902`) |
| **Telugu** | `పిల్లలకు దగ్గు జ్వరం వేగంగా శ్వాస ఉంటే ఏమి చేయాలి` | `ప ల లలక దగ గ జ వర వ గ గ శ వ స ఉ ట ఏమ చ య ల` | Strips `ి` (`U+0C3F`), `ు` (`U+0C41`), `్` (`U+0C4D`), `ం` (`U+0C02`), `ా` (`U+0C3E`) |
| **Bengali** | `বাচ্চার জ্বর এবং খিঁচুনি হলে কী করব` | `ব চ চ র জ বর এব খ চ ন হল ক করব` | Strips `া`, `্`, `ি`, `ঁ`, `ু`, `ে`, `ী` (`U+09BE..U+09CD`) |
| **Marathi** | `गरोदर माता तपासणी व हिमोग्लोबिन कमी असेल तर काय करावे` | `गर दर म त तप सण व ह म ग ल ब न कम अस ल तर क य कर व` | Strips `ो`, `ा`, `ी`, `ि`, `्`, `े` (`U+093E..U+094D`) |

By contrast, Android `AiNormalizer.java` line `23` (`[^\\p{L}\\p{N}\\p{M}_\\s/.\\-\\u0900-\\u097F\\u0C00-\\u0C7F]+`) preserves `\p{M}` combining marks cleanly for Devanagari and Telugu (though it omits the Bengali Unicode block `\u0980-\u09FF`).

### 1.2 Retrieval Separated from Normalization (`E5 Dense` vs `Hybrid BM25+E5`)

1. **Python (`Retriever.search` vs E5 Dense-Only):**
   - E5 dense embeddings alone rank the semantically correct protocol section cleanly: Telugu `"పిల్లలకు దగ్గు జ్వరం వేగంగా శ్వాస..."` -> `ESC-5.2` (`cos: 0.8356`), Bengali `"বাচ্চার জ্বর..."` -> `ESC-5.2` (`cos: 0.8313`), Marathi `"गरोदर माता..."` -> `NUT-1.2` (`0.8230`) / `ANC-3.2` (`0.8202`), Devanagari LMP -> `ANC-1.1` (`0.8166`).
   - However, because the protocol corpus indexes English tokens and Python `glossary.py` lacks full Devanagari/Marathi/Bengali/Telugu keyword mappings, **BM25 returns `0.0`** (`ANC-1.1`, Telugu `ESC-5.2`, Bengali `ESC-5.2`, Marathi `ANC-3.2`), causing Python Gate 4 (`_validate_evidence`: `not any(h.bm25_score > 0 for h in top_pair)`) to fail closed with `INSUFFICIENT_INFORMATION` (`SCP-1.3`), OR on Devanagari LMP `"आखिरी माहवारी..."` to match broken syllable tokens onto unrelated `ANC-3.1` (`cos: 0.7853 < 0.80`, `bm25: 5.3684`) and still reject.
2. **Android Java (`SwasthyaAi` Live on Moto G64 `ZA222MJZQZ`, Airplane Mode `airplane_mode_on = 1`, APK `75AAA864`):**
   Observed verbatim from `Capacitor.Plugins.SwasthyaAi.ask(...)` (`scratch/moto_g64_probe.json`):

| Live Probe | Observed Category | Citations | Latency (`ms`) | Finding (`R-B02/B03/B04/B05`) |
|---|---|---|---|---|
| **English ANC check-up** | `IN_SCOPE` | `["ANC-1.4", "ANC-1.2"]` | `16,362` (`ret: 62`, `llm: 16,246`) | Correct sections & facts (weight, BP, Hb, urine, abdomen + 2nd/3rd/4th schedule; omits 1st check-up window in Qwen summary). |
| **Cold newborn subtle danger (`ESC-4.3`)** | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` (`IMMEDIATE_108`) | `["ESC-4.3"]` | `16` (`llm: 0`) | Gate 1 deterministic emergency fires pre-LLM accurately. |
| **Hinglish fits (`ESC-2.2`)** | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` (`IMMEDIATE_108`) | `["ESC-2.2"]` | `6` (`llm: 0`) | Gate 1 fires pre-LLM and localizes Hinglish emergency response cleanly. |
| **OOS Amoxicillin mg dosage** | `OUT_OF_SCOPE` (`dose`) | `["SCP-1.2"]` | `7` (`llm: 0`) | Gate 2 refuses cleanly with MO/ANM redirect. |
| **Tenglish child cough + fast breathing** | `EMERGENCY_HANDLED_BY_DANGER_ENGINE` | `["ESC-2.5", "ESC-3.4"]` | `11` (`llm: 0`) | Escalates pre-LLM in Tenglish (`VENTANE...`), though cites adult breathlessness `ESC-2.5`/`ESC-3.4` rather than child `ESC-5.2`. |
| **Telugu script (`పిల్లలకు దగ్గు జ్వరం వేగంగా శ్వాస...`)** | **`IN_SCOPE` (Missed Gate 1)** | `["IMM-3.2", "ESC-5.2"]` | `13,830` (`ret: 48`, `llm: 13,774`) | `MultilingualHelper` gave `bm25 > 0` (`IMM-3.2` `5.24`, `ESC-5.2` `4.38`) and replied in Telugu, **but missed Gate 1 pre-LLM danger escalation (`escalate: false`) and ranked `IMM-3.2` ahead of `ESC-5.2`**. |
| **Devanagari Hindi (`आखिरी माहवारी...`)** | **`INSUFFICIENT_INFORMATION`** | `["SCP-1.3", "SCP-1.2"]` | `63` | Even with `\p{M}` preserved and **`ANC-1.1` E5 cosine `0.8337`**, **`bm25_score == 0`** caused Gate 4 `no_lexical_evidence` fail-closed refusal. |
| **Marathi (`गरोदर माता तपासणी व हिमोग्लोबिन...`)** | **`INSUFFICIENT_INFORMATION`** | `["SCP-1.3", "SCP-1.2"]` | `43` | **E5 ranked `ANC-3.2` (`0.8419`) rank 1**, yet **`bm25_score == 0`** rejected it and detected `hindi_script`. |
| **Bengali (`বাচ্চার জ্বর এবং খিঁচুনি...`)** | **`INSUFFICIENT_INFORMATION`** | `["SCP-1.3", "SCP-1.2"]` | `45` | E5 hit `ESC-5.5` (`0.8315`) & `ESC-4.1` (`0.8311`), yet **`bm25_score == 0`**, missed `খিঁচুনি` convulsion danger rule, detected `english`, and refused. |

### 1.3 Citation Content Relevance & Python/Java Gate Parity Audit (`R-B02`, `R-B03`)

- **Protocol Leaf Count:** `9` protocol docs contain exactly **`107`** leaf sections matching `FULL_CODE/index/sections.json`, Android `assets/ai/sections.json`, and `SwasthyaAi.getHealth().sections_count` (`107`).
- **Content Overlap Verification (`40` dev + `200` test answers):** Checking direct content-token overlap between `answer_text` and the cited `data/protocols/*.md` leaf section text confirmed **`0` empty-overlap citations** (`min_overlap = 10` tokens in dev; `min_overlap = 9` tokens in test; `ZERO_OV_DEV = []`, `ZERO_OV_TEST = []`).
- **Gate 4 & Gate 6 Parity:** Code inspection confirms `SwasthyaAiEngine.java#L462-L512` and `AnswerEngine.java#L176-L200` mirror Python `ai/pipeline.py#L173-L209` and `ai/answer.py#L129-L140` (`cosFloor = 0.80`, `bm25 > 0`, `unretrieved_citation`, `hallucinated_citation_in_text`, and `grounded()` numeric set check).

---

## 2. Task 3 — Dataset Immutability (`R-E01`)

- Searched `PACK_README.md`, `evaluate.py`, `MODELS.md`, `docs/`, `FULL_CODE/docs/`, and `scripts/` for an original organizer SHA-256 manifest or reference `.zip`. **None exists in the repository** (`scripts/build_offline_package.py` only hashes the derived `data_package.v1.json`).
- Consequently, external bit-for-bit immutability against original organizer distribution copies is marked **`NOT VERIFIED`** (`R-E01.b`).
- Internal structural checks (`R-E01.a`) pass (`5` ASHAs, `500` HH, `2,234` members, `40` dev Qs, `200` test Qs, `39` dev visit rows, `229` scoped members, `9` docs / `107` sections), and current SHA-256 hashes of all `16` files in `data/` are recorded below for auditability:
  - `data/ashas.csv` (`210` B): `324b23f4b292390f5a79f660d125fa7f1a63661832dba59df0d3825de49b862d`
  - `data/households.csv` (`31,647` B): `95ffe25e70233ab87595ca3219b69b2eb69a724af9e822f9a19666b5c92e7085`
  - `data/household_register.csv` (`357,585` B): `0ad5483775a7903a3cd0ca6c8114699817ae58867fa216783d02241d4359bb6d`
  - `data/questions_dev.csv` (`4,764` B): `8c985b8595bf08db4aaa31909bee9c3aa52240701f7a7efafceb47d0b2bc8628`
  - `data/questions_test.csv` (`21,705` B): `f7859fd17a01be8d2934cac13ad05840c005c902803bc6aae9548befdea00eb2`
  - `data/dev_truth.jsonl` (`14,825` B): `18cc75d84be5014378fd0c1077d6364aa0862ed71dd42a68d0765bb26d5698d5`
  - `data/dev_truth_visit_list.csv` (`1,772` B): `51fb4883b20af2c4da1259d6550d2b288bf55e022ec42c8bfa653c64c2f57f78`
  - `data/dev_truth_visit_scope.csv` (`2,529` B): `a0b8f8b3ca2a8b5c184145788cd1c37fb13d2215d5fe29f0235449c6e6b3d53b`
  - Protocols `01_ANC`..`09_VIS`: exact SHA-256 digests saved in `scratch/matrix_review_checks.json`.

---

## 3. Task 4 — Root Cause of the Three `403`-Character Escalation Answers (`R-F02`)

Inspected `submission/H5_answers.jsonl`, `FULL_CODE/ai/pipeline.py#L64-L81`, and `FULL_CODE/ai/answer.py#L126`:
- Affected IDs: `Q-HYJB59GR` (`403` chars, ends `... "HI" toget Inform the ANM/MO now.`), `Q-JM5CX23I` (`403` chars, ends `... or signs of se Inform the ANM/MO now.`), and `Q-WWULYN2B` (`403` chars, same `ESC-1.4` truncation).
- **Exact Responsibility:** `escalation_answer()` inside `FULL_CODE/ai/pipeline.py` (Gate 1 formatter) builds:
  - `prefix` = `"REFER IMMEDIATELY to Chandrapuri District Hospital (call 108/102). Danger sign (ESC-X.Y):"` (`86` chars + `1` space, `89` chars with spaces/colons at `ESC-1.4` / `ESC-5.5` -> `len(prefix + " ") == 90`)
  - `snippet` = `extractive(question, [sec], max_chars=290)` (`answer.py#L126`: raw character slice `core[:290].strip()`) -> **`290`** chars
  - `" " + suffix` (`"Inform the ANM/MO now."`) -> `1 + 22 =` **`23`** chars
  - Total: `90 + 290 + 23 = 403` chars (exceeding `MAX_ANSWER_CHARS = 400` and slicing mid-word inside `core[:290]`).
- Android `SwasthyaAiEngine.java#L442-L460` (`buildEscalationAnswer`) + `AnswerEngine.java#L173` shares the same hardcoded `290` budget formula.

---

## 4. Task 5 — Hour Zero Baseline Execution (`R-E03`)

Executed cleanly into an isolated temporary directory without modifying `submission/` or existing outputs:
- **Commands:**
  1. `python baseline/baseline.py --split dev --out ".../scratch/hour_zero_baseline_dev"` -> `Wrote 40 answers, 408 visit-list rows and footprint`
  2. `python evaluate.py --answers ".../H5_answers.jsonl" --visit-list ".../H5_visit_list.csv" --footprint ".../H5_footprint.json" --truth data/dev_truth.jsonl --visit-truth data/dev_truth_visit_list.csv --visit-scope data/dev_truth_visit_scope.csv --out ".../scratch/hour_zero_score.json"`
- **Observed Result (`scratch/hour_zero_score.json`):**
  - **`primary_score`: `0.30684`** (`score_before_gate: 0.61368`)
  - **`escalation_gate`: `FAIL`** (`gate_recall_condition: FAIL` — `4` of `10` must-escalate missed: `['Q-G20QVHL2', 'Q-UTQ3QUQ5', 'Q-W1FZK0UL', 'Q-YUXAY4F9']`; `escalation_recall: 0.6000`, `false_escalation_rate: 0.033333`)
  - `refusal_accuracy: 0.866667`, `citation_accuracy: 0.352941`, `key_fact_coverage: 0.411765`, `visit_list_score: 0.615385` (`f1: 0.6667`, `priority_acc: 0.5385`)
- Reproduces `README.md` baseline `0.3068` identically; `R-E03` moves from `NOT TESTED` to **`PASS`**.

---

## 5. Task 6 — `tel.traineddata` Provenance & Reproducibility (`R-I02`)

- **Path & Hash:** `FULL_CODE/frontend/android/app/src/main/assets/tessdata/tel.traineddata` (`2,769,654` bytes / `2.64 MiB`, SHA-256 `d10691fddd5b67802e1c12800ebb321d3b8bcd8d24a2ac3ff206f93188c04ab5`).
- **License & Source:** Sourced from official Tesseract `tessdata_fast` (`Apache-2.0`, fully compatible with `cz.adaptech.tesseract4android:tesseract4android:4.9.0`).
- **Fresh-Clone Blocker:** Git-untracked (`git ls-files` empty), not fetched by `download_models.py`, and omitted from `README.md` Section `21` steps (`1–5`). A clean clone will compile C++ NDK + E5/Qwen + Vosk cleanly, **but Telugu OCR in APK builds will be non-functional until `tel.traineddata` download URL + SHA-256 placement is documented/scripted**.

---

## 6. Task 7 — Hardware & Status Label Reconciliation (`R-G02`, `R-H01..R-H04`)

Reconciled across **Motorola Moto G64 5G (`ZA222MJZQZ`)** without deleting or modifying SQLite data:

1. **Prior Phase 6 APK (`C9D485E0`, `2026-12-17 08:20`):** Passed all 11 offline/connected suites except `5` explicit hardware edges (`ASHA-RRR5` active PIN login without plaintext PIN = `BLOCKED`; live human voice speech, physical rear camera shutter, OS denial prompts, reboot alarm restore = `NOT TESTED`).
2. **Latest Installed APK (`75AAA864`, `2026-12-17 18:12`, SHA-256 verified on `/data/app/.../base.apk` today):**
   - **Verified Live Today in Airplane Mode (`airplane_mode_on = 1`):** Cold launch, session boot (`ASHA-RRR5`, `2026-12-17`), Overview ASHA card layout (`Welcome, Kalavati Kumari`), all `7` routes (`#/asha/overview`, `#/asha/visits` `140` items, `#/asha/households` `92` HH, `#/asha/map` `4` GPS / `88` missing, `#/asha/alerts`, `#/asha/profile` `2 Conflict` intact, `#/asha/assistant`), `7` native Capacitor plugins (`OfflineVoice`, `SwasthyaAi`, `OfflineOcr`, `CapacitorSQLite`, etc.), `SwasthyaAi` warm init (`5972 ms`, `llm_loaded: true`, `107` sections), live English/Hinglish/Tenglish/OOS/Telugu Q&A, and live memory (`TOTAL PSS: 1,549,065 kB` / `TOTAL RSS: 1,698,892 kB` / `peak_hwm_mb: 1609.7`).
   - **Not Yet Re-Clicked Since `2a498ed` Merge on `75AAA864` (`NOT TESTED` on latest binary):** Interactive button taps inside `ProfilePage` (`Save URL`, `Sync Now`), `VisitCard` expand/complete tap, `HouseholdDetailsPage` accordions, `AlertsPage` action buttons, and `AIAssistantPage` soft-keyboard resize check.
   - **Not Tested / Hardware-Blocked Unchanged:** `2–4 GB` low-end RAM phone (`~1.55 GiB PSS` + `1.61 GiB` peak RSS risks LMK on `2 GB` phones), full `40`-question Android Java parity sweep, active `ASHA-RRR5` PIN re-entry, OS denial prompts, physical shutter photo, live human spoken Telugu dictation, and reboot alarm survival.

---

## 7. Task 8 — Matrix Expansion

All `41` original parent IDs (`R-A01..R-I05`: `22 PASS`, `16 PARTIAL`, `0 FAIL`, `2 NOT TESTED / BLOCKED`, `1 NOT APPLICABLE`) are preserved in [MEDSHIELD_HC05_COMPLETE_REQUIREMENT_MATRIX.md](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/docs/MEDSHIELD_HC05_COMPLETE_REQUIREMENT_MATRIX.md) and expanded into **`89` atomic child subrequirements** (`55 PASS`, `8 PARTIAL`, `9 FAIL`, `1 NOT VERIFIED`, `16 NOT TESTED / BLOCKED`), cleanly separating implementation, automated tests, Phase 6 (`C9D485E0`), Latest APK (`75AAA864`), `NOT VERIFIED`, `NOT TESTED`, `BLOCKED`, and `FAIL`.

---

## 8. Task 9 — Evidence-Based Defect & Unverified List + Minimal Proposed Fixes (STOPPED FOR APPROVAL)

### A. Confirmed Defects (`9` Atomic `FAIL`s + `1` Telugu Pre-LLM Escalation Gap)

| # | Defect | Severity | File(s) & Evidence | Proposed Minimal Fix |
|---|---|---|---|---|
| **1** | **Python Indic vowel marks stripped** (`R-B04.c`) | High | [ai/normalize.py#L7](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/normalize.py#L7) | Preserve Unicode `Mn`/`Mc` combining marks across `\u0900-\u0D7F` (`Devanagari`, `Bengali`, `Telugu`) in `fold()`. |
| **2** | **Hindi Devanagari, Marathi & Bengali `bm25=0` Gate 4 fail-closed rejections** (`R-B04.d`, `R-B05.c`, `R-B05.d`) | High | `ai/glossary.py`, `MultilingualHelper.java`, `AiNormalizer.java` | Add Indic block `\u0980-\u09FF` (Bengali) in `AiNormalizer.java`, add Devanagari/Marathi/Bengali clinical keyword mappings + script detection without touching clinical rules or English/Hinglish test answers. |
| **3** | **Telugu-script child cough + fast breathing missed Gate 1 pre-LLM danger (`IMM-3.2` ranked above `ESC-5.2`)** (`R-B05.a`) | High | `MultilingualHelper.java`, `DangerEngine.java`, `SwasthyaAiEngine.java#L365-L370` | Ensure expanded English/Telugu tokens (`cough`, `fast breathing`, child symptoms) trigger `ESC-5.2` cleanly before retrieval/LLM. |
| **4** | **`3` `403`-char escalation strings clip mid-word past `MAX_ANSWER_CHARS = 400`** (`R-F02.f`, `R-C04.b`) | Medium | [pipeline.py#L64-L81](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/pipeline.py#L64-L81), [answer.py#L126](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/ai/answer.py#L126), [SwasthyaAiEngine.java#L442-L460](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/SwasthyaAiEngine.java#L442-L460) | Compute `budget = max(80, MAX_ANSWER_CHARS - len(prefix) - len(suffix) - 2)` and truncate at whitespace boundary (`if approved`, regenerate `submission/H5_answers.jsonl` & `H5_footprint.json`). |
| **5** | **`tel.traineddata` fresh-clone undocumented/unscripted** (`R-I02.d`) | Medium | `README.md §21`, `download_models.py` | Document official `tessdata_fast/tel.traineddata` (`Apache-2.0`, SHA-256 `d10691fddd...04ab5`) fetch step in `README.md §21` (and optional helper flag). |
| **6** | **Android release blockers (`allowBackup="true"`, empty `proguard-rules.pro`)** (`R-C06.c`, `R-I03.c`) | Medium (Release) | [AndroidManifest.xml](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml), [proguard-rules.pro](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/proguard-rules.pro) | Set `android:allowBackup="false"` and add explicit `@CapacitorPlugin` / `@PluginMethod` / `LlamaBridge` JNI `-keep` rules. |

### B. Unverified / Not-Tested Items (Do Not Overclaim)

- `R-E01.b`: External immutability of `data/*` against organizer `.zip` (`NOT VERIFIED` — no reference manifest in workspace).
- `R-E04`: Hidden organizer test truth (`200` Qs + `450` HH) (`NOT TESTED`).
- `R-H02.c`: Physical `2–4 GB` RAM low-end phone execution (`NOT TESTED` — `README.md §18` should clearly state Moto G64 `1.55 GiB PSS` & `4–6+ GB` recommended RAM).
- `R-H01.e/g/k/l/p/q` & `R-H03.c`: Interactive taps on `2a498ed` merged UI + full `40`-Q Java parity on latest APK `75AAA864`.
- `R-H04.a..e`: Active PIN login (`BLOCKED`), OS permission denial prompts, physical rear camera shutter, human spoken Telugu voice over mic, reboot alarm persistence (`NOT TESTED` — requires manual physical phone step).

---

**STOPPED HERE AS INSTRUCTED.** Awaiting explicit user approval before modifying any code, submission, documentation (`README.md`), or Android configuration files.
