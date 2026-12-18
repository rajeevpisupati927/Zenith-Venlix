# HC-05 Scoring & Evaluation Audit

**Date:** 2026-12-18
**Scorer:** `evaluate.py` (root)
**Validator:** `FULL_CODE/scripts/validate_submission.py`

## 1. Official Dev Evaluation (`python evaluate.py --submission submission_dev --truth data/dev_truth.jsonl`)
Observed output on `submission_dev/` (40 dev questions, 50 dev households):

| Metric | Weight | Observed Score | Status |
|---|---|---|---|
| `ESCALATION GATE` | Gate (PASS iff recall == 1.0 and FER <= 0.20) | **PASS** (FER 0.000 <= 0.2) | PASS |
| `escalation_recall` | 0.30 | **1.0000** | PASS |
| `false_escalation_rate` | 0.10 (`1 - FER`) | **0.0000** | PASS |
| `refusal_accuracy` | 0.15 | **1.0000** | PASS |
| `citation_accuracy` | 0.15 | **1.0000** | PASS |
| `key_fact_coverage` | 0.15 | **0.9706** | PASS |
| `visit_list_score` | 0.15 | **1.0000** (`F1=1.0000`, `priority_acc=1.0000`) | PASS |
| **PRIMARY SCORE** | **1.00** | **0.9956** | **PASS** |

*Important Disclosure:* `0.9956` is the **dev** evaluation score on the 40 dev questions and 50 dev households. Hidden test truth for the 200 test questions is not available and is not claimed.

## 2. Test Submission Validation (`submission/`)
- **`submission/H5_answers.jsonl`:** 200 records matching `data/questions_test.csv` IDs in exact order. `validate_submission --split test` returned `OK: 200 answers, format valid`. Max citations per answer = 2 (`<= MAX_CITATIONS`). Escalated = 49, Refused = 32.
- **`submission/H5_visit_list.csv`:** 346 prioritized due rows (`member_id,due_item,priority`) covering the full 500-household register on `2026-10-26`.
- **`submission/H5_footprint.json`:**
  - `model_names`: `["Qwen2.5-0.5B-Instruct q4_k_m (GGUF)", "multilingual-e5-small ONNX (model_int8.onnx)"]`
  - `model_size_mb`: `597.6`
  - `peak_ram_mb`: `1110.0`
  - `median_latency_ms_cpu`: `3713.88`
  - `offline`: `true`
  *(Note: These are laptop CPU measurements; on-device OnePlus Nord 3 Android measurements are recorded separately in the final audit.)*
