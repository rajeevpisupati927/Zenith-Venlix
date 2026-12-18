# HC-05 Post-Akhil Integration Traceability Matrix

**Date:** 2026-12-18
**Branch:** `feat/android-native-ai-and-sqlite-repair`

| Requirement | Implementation | Evidence / Test | Status |
|---|---|---|---|
| **Protocol-grounded Q&A (9 docs, 107 leaf sections, max 2 citations)** | `FULL_CODE/ai/pipeline.py`, `retrieve.py`, `answer.py`, `FULL_CODE/index/` | 107 leaf sections verified; `evaluate.py` dev `citation_accuracy = 1.0000`, `key_fact_coverage = 0.9706`; `validate_submission --split test` max citations = 2 | **PASS** |
| **Hard-coded danger-sign escalation layer before LLM** | `FULL_CODE/ai/danger.py`, `pipeline.py` (Gate 1) | `evaluate.py` dev `ESCALATION GATE: PASS`, `escalation_recall = 1.0000`, `false_escalation_rate = 0.0000` | **PASS** |
| **Out-of-scope refusal & MO/ANM redirect** | `FULL_CODE/ai/scope.py`, `pipeline.py` (Gate 2) | `evaluate.py` dev `refusal_accuracy = 1.0000`; `submission/H5_answers.jsonl` has 32 refused, 49 escalated | **PASS** |
| **Daily Visit List (500 households, fixed date `2026-10-26`)** | `FULL_CODE/data_engine/`, `FULL_CODE/config.py` (`TODAY=2026-10-26`), `FULL_CODE/frontend/src/data_engine/` | `evaluate.py` dev `visit_list_score = 1.0000` (`F1=1.0000`, `priority_acc=1.0000`); Vitest `visParity.test.ts` 39/39 dev & 346/346 Python parity | **PASS** |
| **Offline CPU execution & footprint (`H5_footprint.json`)** | `Qwen2.5-0.5B-Instruct q4_k_m` + `multilingual-e5-small model_int8.onnx` | Laptop: `597.6` MB, `1110.0` MB peak RAM, `3713.88` ms median CPU latency, `offline: true`. Android CPH2491: `384,914` KB PSS (~375.9 MB), APK `1,206,875,689` bytes | **PASS** |
| **Stretch: Voice input & offline sync queue** | `OfflineVoicePlugin.java`, `VoiceNoteControl.tsx`, `FULL_CODE/api/sync_store.py`, `FULL_CODE/frontend/src/storage/` | Vitest `stretchSyncAndVoice.test.ts` (6/6), `sqliteMigrations.test.ts` (10/10), `offlineSqliteAndAuth.test.ts` (2/2) | **PASS** |
| **Akhil `c454bdb` + `548f8f8` integration** | `FULL_CODE/api/ai_app.py`, `ai_routes.py`, `main.py`, `openapi.json`, `scripts/*`, `tests/*` | Backend `pytest tests/ -q`: **499 passed, 1 failed** (`test_eda_notebook_is_valid_json_and_executable` path mismatch); Frontend `tsc`, `vitest` (20 files / 78 tests), `vite build` all passed | **PARTIAL** |
