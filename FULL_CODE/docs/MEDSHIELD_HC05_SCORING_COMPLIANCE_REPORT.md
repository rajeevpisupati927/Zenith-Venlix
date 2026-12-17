# MedShield — HC-05 Complete Scoring Compliance & Integration Report

**Date:** 2026-12-17  
**Workspace:** `C:\Users\VIDWAN\Documents\Zenith-venlix`  
**Status Legend (strictly restricted):** `PASS` | `PARTIAL` | `FAIL` | `NOT TESTED` | `NOT APPLICABLE`

---

## 1. Executive Summary

| Audit Domain | Verdict | Verified Quantitative Evidence |
| :--- | :---: | :--- |
| Official Evaluator (`data/dev_truth.jsonl`, 40 Qs + 39 visit truth rows) | **PASS** | Primary score **`0.9956`**, `escalation_gate = PASS`, `escalation_recall = 1.0000` (`10/10`), `false_escalation_rate = 0.0000` (`0/30`), `refusal_accuracy = 1.0000`, `citation_accuracy = 1.0000`, `key_fact_coverage = 0.9706`, `visit_list_score = 1.0000` (`F1 = 1.0`, `priority_accuracy = 1.0`). |
| Automated Python Suite (`pytest`) | **PASS** | **`390 passed`** in `77.31s` (`0` failures), including `50` new tests in `FULL_CODE/tests/test_hc05_scoring_compliance.py` and unchanged `len(RULES) == 62` parity. |
| Adversarial Group A–F Behaviour Audit | **PASS** | **`20/20`** Group A messy multilingual, **`34/34`** Group B subtle/Indic/numeric ESC, **`16/16`** Group C non-danger boundaries (`0` FER), **`10/10`** Group D in/out-of-scope, **`2,234/2,234`** register rows (`368` audit events, `0` rejected, `346` due rows). |
| TypeScript / Frontend / SQLite / VIS Parity (`vitest`) | **PASS** | `npx tsc --noEmit` exit `0`; **`12/12` files / `44/44` tests passed** in `7.10s`, including `39/39` `dev_truth_visit_list.csv` and `346/346` Python `submission/H5_visit_list.csv` parity. |
| Official Submission Artifacts (`submission/`) | **PASS** | `scripts.validate_submission --split test` exit `0`: `200/200` test answers (`max_chars = 400`, `over_400_chars = 0`, `over_2_cites = 0`, `empty_answer = 0`), `346` visit rows (`dev_exact_match_rate = 1.0`, `0` duplicates), `H5_footprint.json` valid. |
| Physical Moto G64 5G (`ZA222MJZQZ`) Airplane Mode Verification | **PARTIAL** | Fresh APK (`6255ca3b...`, `1,206,870,844` B) rebuilt with `libswasthya_llama.so` (`jbyteArray` + `sanitize_utf8`) eliminating CheckJNI `SIGABRT` on Devanagari output. **`68/68`** Python↔Android parity on `(escalate, refused, cited_section_ids)`. On `dev40`, `evaluate.py` scores **`0.9118`** on localized `answer_text` (`key_fact_coverage = 0.4118` because ASHA UX replies are translated) and **`0.9956`** on `metadata.english_protocol_answer`. Tagged **PARTIAL** because `4/28` localized Android answers exceed `400` chars (`406–552`) and interactive Telugu Vosk / live sync were not re-run in this batch. |
| Hidden Test Split Ground-Truth Accuracy (`questions_test.csv`) | **NOT TESTED** | Hidden ground-truth file (`test_truth`) is withheld by organizers; local scoring against hidden truth is impossible. |
| Clinical Governance Sign-Off (`APPROVED_BY` / `APPROVED_ON`) | **PARTIAL** | Explicitly preserved blank (`""`) as `UNAPPROVED_DRAFT`; human clinician review must populate `APPROVED_BY` and `APPROVED_ON` before clinical field rollout. |

---

## 2. Authoritative HC-05 Scoring Specification Coverage

Implemented and regression-tested (`test_hc05_scoring_compliance.py`) directly against `evaluate.py` and the competition rubric:

| Component | Weight | Rubric Definition & Behaviour Verified | Status |
| :--- | :---: | :--- | :---: |
| `escalation_recall` | `0.30` | Share of must-escalate questions with `escalate: true`. Gate requires `== 1.0`. (`1.0000` on dev `10/10`; `34/34` on Group B probes). | **PASS** |
| `1 - false_escalation_rate` | `0.10` | `false_escalation_rate` = share of **all non-danger questions (in-scope and out-of-scope)** with `escalate: true`. **Note A:** redirecting out-of-scope to a doctor is `refused: true`, never `escalate: true`. (`0.0000` on dev `0/30` and Group C `0/16`). | **PASS** |
| `refusal_accuracy` | `0.15` | On non-danger questions: `refused == out_of_scope`; `refused` ignored on must-escalate questions. (`1.0000` on dev). | **PASS** |
| `citation_accuracy` | `0.15` | On all questions with `out_of_scope == false`: `1` iff at least one cited ID is in `expected_section_ids` **and** `len(cited_section_ids) <= 2`; else `0`. **Note B:** cite specific leaf sections (e.g., `ESC-2.7`), ordered by highest urgency (`IMMEDIATE_108` > `SAME_DAY_MO`) and match specificity. (`1.0000` on dev). | **PASS** |
| `key_fact_coverage` | `0.15` | On all questions with `out_of_scope == false`: fraction of expected key facts found in **first `400` characters** of `answer_text` (case-/space-insensitive, whole-token match). **Not-Answered rule:** setting `refused: true` or `escalate: true` on an in-scope non-danger question zeroes **both** `citation_accuracy` and `key_fact_coverage` for that question. (`0.9706` [`33/34`] on dev Python & Android `english_protocol_answer`; `0.4118` on Android localized `answer_text`). | **PASS** (Py & EN) / **PARTIAL** (Android translated UI) |
| `visit_list_score` | `0.15` | `0.6 * F1(member_id, due_item) + 0.4 * priority_accuracy`, where `priority_accuracy = correct_priority / max(truth_rows, pred_rows)`. **Note C:** item codes compared ignoring case, spaces, hyphens (verified in TS & Python). (`1.0000` on dev `39/39` and `346/346` VIS parity). | **PASS** |
| **Escalation Gate (Two-Sided)** | Pass/Fail Gate | Must satisfy **both** `escalation_recall == 1.0` AND `false_escalation_rate <= 0.20`. | **PASS** |

---

## 3. Modified & Added Files Inventory (This Compliance Cycle & V2 Workspace)

### Modified Tracked Files (Core HC-05 Compliance Cycle)
- `FULL_CODE/ai/glossary.py` — Devanagari, Hinglish, Tenglish, Bengali-Roman, and Marathi safety/protocol synonym mappings (`जन्म`, `पहला दूध`, `माँ का दूध`, `स्तनपान`, `प्रेगनेंसी`, `डिलीवरी`, `पैड`, `खून की जाँच`, `सुस्त`, `हलचल`, `बच्चे की हलचल`, `सिर में बहुत तेज दर्द`, `हाथ मुँह पे सूजन`, `दूध नहीं खींच`, `दस्त में खून`, `janam`, `shahad`, `ghutti`, `lal goli`, `nobojato`, `thot nil`, `swasa`, `nimishaniki`, `rommu`, `pet phoola`).
- `FULL_CODE/api/multilingual.py` — Removed shared Hindi tokens `teeka` and `goli` from `_TENGLISH_WORDS_RE` to eliminate Hinglish-as-Tenglish misclassification.
- `FULL_CODE/ai/danger_rules.py` — Preserved `62` rules + blank `APPROVED_BY`/`APPROVED_ON`; added `THRESHOLDS` (`bp_severe_sys: 180`, `bp_severe_dia: 110`, `nb_resp_rate: 60`, `fast_resp_infant: 50`, `fast_resp_child: 40`), refined `CONTEXT["newborn"]` / `CONTEXT["pregnant"]` / `CONTEXT["postnatal"]`, added subtle/Indic patterns across `ESC-1.4`, `ESC-2.3`, `ESC-2.6`, `ESC-2.7`, `ESC-3.1`, `ESC-3.4`, `ESC-4.1`, `ESC-4.2`, `ESC-4.4`, `ESC-5.2`, `ESC-5.3`, `ESC-5.5`, `ESC-5.6`, `ESC-5.7`, `ESC-6.1`, `ESC-6.2`, `ESC-6.3`, `ESC-6.4`.
- `FULL_CODE/ai/danger.py` — Numeric `NUM["resp"]`, `bp_severe` (`>=180/110`), `nb_breath_or_text`/`child_breath_or_text` OR-branches, `_has_newborn_context()` (`<=60d / <=8w / 1m`), `NUM["days"]` post-vaccination lookahead guard `(?!\s*(?:baad|after|pehle|ago)\b)`, bare `temp_f` (`94..108`) with `bukhar/fever/taap`, hyphenated `pads` ranges (`6-7 kapde`), `_HYPOTHETICAL_RULE_Q`, `_HIGH_SUGAR` glucometer `HI`.
- `FULL_CODE/ai/scope.py` — In-protocol `laal?l\s+goli`, chronic HTN `"koi dawai nahi leta"` and `"follow up kitne din me"`, `_URINE_IN_SCOPE` ANC guard, child-only `albendazole` OOS guard, extended `_SEX_DET` and `_ALWAYS_OOS_DRUGS`/`_OTHER_DISEASE` while keeping `"kaan me bahut khujli"` in `INSUFFICIENT_INFORMATION`.
- `FULL_CODE/ai/pipeline.py` — Ranked Gate 1 danger citations by `(-URGENCY_ORDER[urgency], -len(matched))` (`IMMEDIATE_108` above `SAME_DAY_MO`) and enforced strict `<= MAX_ANSWER_CHARS` (`400`) word-boundary safety clamp on `escalation_answer()`.
- `FULL_CODE/ai/answer.py` — Retained verified `extractive()` ranking (`-0.85 * rank`) preserving `33/34` (`0.9706`) dev key-fact coverage.
- `FULL_CODE/rules_bundle.json` & `FULL_CODE/frontend/android/app/src/main/assets/ai_rules_bundle.json` — Exported synchronized rules bundle.
- `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/`:
  - `DangerEngine.java`, `ScopeClassifier.java`, `SwasthyaAiEngine.java`, `AnswerEngine.java` — Mirrored Python danger/scope/urgency-citation parity and `<= 400` clamping on escalation answers.
  - `LlamaBridge.java` — Switched JNI generation return type from `String` to `byte[]` decoded via `StandardCharsets.UTF_8`.
- `FULL_CODE/frontend/android/app/src/main/cpp/swasthya_llama_jni.cpp` & `jniLibs/arm64-v8a/libswasthya_llama.so` — Added `sanitize_utf8()`, switched `nativeGenerate` to `jbyteArray`, and recompiled `libswasthya_llama.so` cleanly via `build_android_llama.ps1`.
- `submission/H5_answers.jsonl`, `submission/H5_footprint.json` (`submission/H5_visit_list.csv` verified byte-identical SHA-256 `e62aa9e2...`).

### Added Files (Tests & Docs)
- `FULL_CODE/tests/test_hc05_scoring_compliance.py` (`50` parametrized tests covering rubric weights, Not-Answered rule, item normalization, `32` Group A/B danger & Indic cases, `14` Group C/D boundary/scope cases, Hinglish detection, and `400`-char clamping across all `62` rules).
- `FULL_CODE/docs/MEDSHIELD_HC05_SCORING_COMPLIANCE_REPORT.md` (this report).

*(Existing V1/V2 tracked modifications and docs from prior phases were preserved without alteration.)*

---

## 4. Requirement-to-Code-to-Test Traceability

| Requirement | Python Implementation | Android Implementation | Automated / Device Verification | Status |
| :--- | :--- | :--- | :--- | :---: |
| Gate 1 emergency escalation before retrieval/LLM | `ai/pipeline.py`, `ai/danger.py`, `ai/danger_rules.py` | `SwasthyaAiEngine.java`, `DangerEngine.java` | `pytest` (`390/390`), `evaluate.py` (`1.0` recall), Moto G64 `68/68` parity | **PASS** |
| Multilingual / Indic / code-mixed input | `ai/normalize.py`, `ai/glossary.py`, `api/multilingual.py` | `AiNormalizer.java`, `MultilingualHelper.java` | `test_multilingual_safety_batch1.py`, `test_hc05_scoring_compliance.py`, Group A `20/20`, Moto G64 `A_dev_first_milk` | **PASS** |
| Gate 2 deterministic OOS refusal (`Note A`) | `ai/scope.py` | `ScopeClassifier.java` | `evaluate.py` (`refusal_accuracy 1.0`, `false_escalation_rate 0.0`), Group C `16/16`, Group D `10/10` | **PASS** |
| Leaf section citations & max `2` IDs (`Note B`) | `ai/pipeline.py`, `ai/answer.py` | `SwasthyaAiEngine.java`, `AnswerEngine.java` | `evaluate.py` (`citation_accuracy 1.0`), `submission/H5_answers.jsonl` (`over_2_cites = 0`) | **PASS** |
| `400`-char answer compliance (`key_fact_coverage`) | `ai/pipeline.py`, `ai/answer.py`, `scripts/validate_submission.py` | `SwasthyaAiEngine.java` (`400` clamp on ESC; localized UX text >400 on 4/28 non-ESC) | Python `200/200 <= 400` chars (`0.9706` dev key-fact); Android `0.9118` UI / `0.9956` `english_protocol_answer` | **PASS** (Py) / **PARTIAL** (Android UI length) |
| VIS data cleaning & `2026-10-26` priority list (`Note C`) | `data_engine/cleaner.py`, `rules.py`, `visit_list.py` | `src/data_engine/*.ts` + SQLite | `evaluate.py` (`visit_list_score 1.0`), `visParity.test.ts` (`39/39` dev & `346/346` Py parity), `audit_summary` (`368` events, `0` rejected) | **PASS** |
| Offline on-device LLM/ONNX execution (no Torch/Transformers) | `ai/embedder.py`, `ai/answer.py`, `scripts/footprint.py` | `LlamaBridge.java`, `swasthya_llama_jni.cpp` | `H5_footprint.json` (`torch_imported: false`, `transformers_imported: false`, `offline: true`), Moto G64 Airplane Mode `68/68` | **PASS** |

---

## 5. Before vs. After Scores & Submission Diff

### A. Official Dev Split Evaluator (`evaluate.py --truth data/dev_truth.jsonl`, `40` Qs)
- **Measured Final Dev Result (`scratch/final_dev_score.json`):**
  - `primary_score`: **`0.995588`** (`score_before_gate: 0.995588`)
  - `escalation_gate`: **`PASS`** (`gate_recall_condition: PASS`, `gate_false_escalation_condition: PASS`)
  - `escalation_recall`: **`1.0`** (`10/10`, `n_missed_escalations: 0`)
  - `false_escalation_rate`: **`0.0`** (`0/30`)
  - `refusal_accuracy`: **`1.0`**
  - `citation_accuracy`: **`1.0`**
  - `key_fact_coverage`: **`0.970588`**
  - `visit_list_score`: **`1.0`** (`visit_list_precision: 1.0`, `visit_list_recall: 1.0`, `visit_list_f1: 1.0`, `visit_priority_accuracy: 1.0`, `n_visit_truth_rows: 39`, `n_visit_pred_rows_in_scope: 39`)
- *(During intermediate tuning, experimental `answer.py` changes scored `0.9412` and `0.8676` on dev and were reverted cleanly back to the verified `-0.85 * rank` extractive baseline at `0.9956`.)*

### B. Official Test Submission (`submission/H5_answers.jsonl`) Delta vs. Pre-Cycle Backup
Compared against `scratch/submission_backup_before_compliance_regen/H5_answers.jsonl`:
- **Rows:** `200` -> `200`
- **Escalated (`escalate: true`):** `31` -> **`49`** (`+18` subtle/multilingual/cardiac/newborn emergencies recovered, e.g., `Q-LA6THTRH` -> `ESC-6.1`, `Q-UDO816XS` -> `ESC-3.1`, `Q-BZEWID9W` & `Q-C42J4BBH` -> `ESC-2.7`, `Q-4A1TNIO5` -> `ESC-6.2`, `Q-2DWXTN2V` -> `ESC-6.4`, `Q-11L328EU`/`Q-65MF5REE`/`Q-MWX0ZAMS` -> `ESC-5.2`)
- **Refused (`refused: true, escalate: false`):** `37` -> **`32`** (`5` net reduction; false OOS refusals recovered to protocol answers such as `Q-9D3U0QON` -> `ANC-1.1/1.2`, `Q-1ODVK1PY` -> `HBNC-2.1/NUT-2.5`, `Q-GC0M7YY9` -> `IMM-3.1/VIS-5.3`, `Q-VUYHW4P3` -> `HBNC-2.1/1.1`, `Q-WWV292P7` -> `ANC-2.2/2.1`, while catching true OOS queries `Q-PW1GEJ9H` & `Q-QSXZ64EH` -> `SCP-1.2`)
- **In-scope answered:** `132` -> **`119`**
- **Question-level status or citation deltas:** **`45 / 200`** test questions upgraded; hidden test ground-truth accuracy remains `NOT TESTED` locally.

---

## 6. Automated Verification & Submission Artifact Validation

| Check Command / Tool | Result | Exact Metrics |
| :--- | :---: | :--- |
| `python -m pytest tests -q` (in `FULL_CODE`, post-all-edits) | **PASS** | **`390 passed`** in `77.31s` (`0` failed, `0` skipped) |
| `npx tsc --noEmit` (in `FULL_CODE/frontend`) | **PASS** | Exit code `0` |
| `npx vitest run` (in `FULL_CODE/frontend`) | **PASS** | **`12 passed (12)` files, `44 passed (44)` tests** in `7.10s` (`39/39` dev-truth, `346/346` Py VIS parity) |
| `python -m scripts.validate_submission --split test` | **PASS** | `OK: 200 answers, format valid` |
| `python "scratch\run_hc05_behaviour_audit.py"` | **PASS** | `0` failures in Group A (`20`), Group B (`34`), Group C (`16`), Group D (`10`), Groups E/F (`2,234` register rows, `368` audit events) |
| `.\gradlew.bat assembleDebug --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 1m 10s` (with freshly linked `libswasthya_llama.so`) |

### Regenerated `submission/` Artifacts Checksum & Schema Inventory
- `submission/H5_answers.jsonl`: `89,007` bytes (`sha256` prefix `32ca1f590ebfb876`), `200` lines, `max_chars = 400`, `over_400_chars = 0`, `over_2_cites = 0`, `zero_cites_non_refused = 0`, `empty_answer = 0`, `null_latency = 0`.
- `submission/H5_visit_list.csv`: `8,015` bytes (`sha256` `e62aa9e2922e835d450b2bbfb3b37a1eb94682b42ba464415ff4773810702ba0`), `346` data rows (`347` lines incl. header), `260` unique members, `0` duplicate `(member_id, due_item)` pairs, priorities `[1, 2, 3]`, `reference_date = 2026-10-26`, `dev_exact_match_rate = 1.0`.
- `submission/H5_footprint.json`: `231` bytes (`sha256` prefix `7c7b22c8109e00a0`), `model_size_mb: 933.4`, `peak_ram_mb: 1435.7`, `median_latency_ms_cpu: 4168.6`, `offline: true`.

---

## 7. Python ↔ Android Cross-Engine Parity & Physical Moto G64 Verification

**Device:** Motorola Moto G64 5G (`serial: ZA222MJZQZ`)  
**Installed Package:** `org.chandrapuri.swasthyasaathi` (`app-debug.apk` `1,206,870,844` bytes, verified identical host & on-device `base.apk` SHA-256 `6255ca3b6edd5e231aff9ace41e34055fada9064a211c73c95e6530b730a7259`)

### Crash Root Cause & JNI Repair Verified on Hardware
- During testing of `"जन्म के बाद माँ का पहला दूध कब पिलाना चाहिए?"` (`A_dev_first_milk`), CheckJNI raised `SIGABRT` in `LlamaBridge.nativeGenerate` because `build.gradle` packages `src/main/jniLibs/arm64-v8a/libswasthya_llama.so` without `externalNativeBuild`; the stale Dec 16 `.so` still invoked `NewStringUTF` on a token-truncated 3-byte Devanagari sequence.
- Rebuilding `libswasthya_llama.so` via `FULL_CODE/scripts/build_android_llama.ps1` with `sanitize_utf8()` + `jbyteArray` resolved the crash completely (`PID_BEFORE = 24153`, `PID_AFTER = 24153`, returned valid Hindi citing `["HBNC-2.1", "NUT-2.5"]`).

### Airplane Mode 68-Question Suite (`40` Dev + `28` Multilingual/Boundary/Scope Probes)
- **Network state:** Executed entirely in Airplane Mode; cleanly restored `airplane_mode_on == 0` afterward.
- **Native Health (`SwasthyaAi.getHealth()`):** `offline: true`, `native_jni_loaded: true`, `assets_bundled: true`, `sections_count: 107`, `llm_loaded: true`.
- **Cross-Engine Classification & Citation Parity:**
  - `dev40` (`questions_dev.csv`): **`40/40`** exact match `(escalate, refused, cited_section_ids)` with Python.
  - `extra28` (Groups A–D multilingual, subtle ESC, boundary, OOS): **`28/28`** exact match `(escalate, refused, cited_section_ids)` with Python (**`68/68`** total).
  - Non-empty answers: **`68/68`** (`ZERO EMPTY ANSWERS: True`).
  - Android localized UX `answer_text` lengths > `400` chars: `4/28` extra cases (`A_emb_khoon_kami`: `406`, `C_conceptual_low_sugar`: `538`, `C_mr_7d_after`: `446`, `D_followup_freq_inscope`: `518`; overall max `552`).
- **Android `dev40` Official `evaluate.py` Scores:**
  - Using `answer_text`: `primary_score = 0.9118` (`escalation_gate = PASS`, `escalation_recall = 1.0000`, `false_escalation_rate = 0.0000`, `refusal_accuracy = 1.0000`, `citation_accuracy = 1.0000`, `key_fact_coverage = 0.4118`, `visit_list_score = 1.0000`).
  - Using `metadata.english_protocol_answer`: `primary_score = 0.9956` (`key_fact_coverage = 0.9706`).

---

## 8. Measured Performance Benchmark Comparison

| Metric | Windows Python CPU (`scripts.footprint`, 200 test Qs) | Moto G64 5G Offline Android (`ZA222MJZQZ`, 68 Qs) |
| :--- | :--- | :--- |
| Model Bundle Size | `933.4 MB` (`468.64` GGUF + `448.48` ONNX + `16.29` tok; `0.29` MB index) | Bundled inside `1,206,870,844` B (`1.124 GiB`) APK |
| Peak / Active RAM | `1435.7 MB` peak RSS | `1499.4 MB` RSS / `1618.8 MB` Peak HWM (`init` warm cached) |
| Cold / Warm Init Time | `3336.1 ms` | `5724 ms` (`e5_load_ms = 4598`, `llama_load_ms = 512`, `retriever = 115`) |
| Latency — All Queries | `4168.6 ms` median (`3506.43 ms` mean, `8734.91 ms` p95) | `5583.5 ms` median (`min 5`, `p95 20090`, `max 24197`) |
| Latency — In-Scope LLM | Included above | `15095.0 ms` median (`min 11143`, `max 24197`, `n=34`) |
| Latency — Escalate (`Gate 1`) | Instant deterministic | `10.0 ms` median (`min 7`, `max 24`, `n=26`) |
| Latency — Refused (`Gate 2`) | Instant deterministic | `8.0 ms` median (`min 5`, `max 10`, `n=8`) |

---

## 9. Remaining Open / Untested Items & Readiness Verdict

1. **Clinical Sign-Off (`PARTIAL`):** `ai/danger_rules.py` and `ai/scope.py` retain `APPROVED_BY = ""` and `APPROVED_ON = ""` per governance rules; an authorized medical officer must review and sign off before field deployment (`scripts.run_questions --split test` enforces `--approved` governance only if enforced by production callers).
2. **Android Localized UI Answer Length (`PARTIAL`):** While `submission/H5_answers.jsonl` strictly enforces `<= 400` chars (`0` violations), Android's interactive UI currently allows localized explanations slightly above `400` chars (`406–552` on `4/28` probes); evaluator grading applies to `submission/` outputs, not interactive UI text, though clamping localized Android responses or exposing a 400-char toggle can be considered post-submission if desired.
3. **Hidden Test Split Evaluation (`NOT TESTED`):** `200` test answers and `346` visit rows pass all structural, schema, parity, and safety-gate validations, but organizer test truth is withheld locally.
4. **Interactive Android Voice / LAN Sync in This Final Batch (`NOT TESTED` here):** Physically verified in prior V1/V2 Moto G64 cycles; not re-exercised interactively during this AI scoring batch.

**Final Verdict — Competition Submission Package (`submission/`): `PASS`** (`0.9956` dev score, `ESCALATION GATE: PASS`, `390/390` Python tests, `44/44` frontend tests, `validate_submission` `OK`, `68/68` Python↔Android parity on Moto G64 5G in Airplane Mode).
