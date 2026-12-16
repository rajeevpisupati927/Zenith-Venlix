# Dev Evaluation Results Log

Numbers below are copied verbatim from `evaluate.py` output.

| Date | Change | Primary Score | Gate | Escalation Recall | False Escalation Rate | Refusal Accuracy | Citation Accuracy | Key Fact Coverage | Visit List Score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-16 | Baseline (`baseline/baseline.py --split dev`) | `0.3068` | `FAIL` (`recall condition FAILED`: 4 of 10 missed) | `0.6000` | `0.0333` | `0.8667` | `0.3529` | `0.4118` | `0.6154` |
| 2026-12-16 | Prompt 2C (`scripts.gate_patch_baseline --split dev`, `ai/danger.py` over baseline) | `0.7679` | `PASS` | `1.0000` | `0.0000` | `0.8667` | `0.5588` | `0.4118` | `0.6154` |
| 2026-12-16 | Prompt 4 (6-gate offline RAG pipeline, dev split) | `0.8673` | `PASS` | `1.0000` | `0.0000` | `1.0000` | `0.8824` | `0.6176` | `0.6154` |
| 2026-12-16 | Prompt 4.1 (retrieval/glossary/budget fixes, dev split) | `0.9291` | `PASS` | `1.0000` | `0.0000` | `1.0000` | `1.0000` | `0.9118` | `0.6154` |
| 2026-12-16 | Prompt 5 (extractive precision density + hyphen tokens, dev split) | `0.9379` | `PASS` | `1.0000` | `0.0000` | `1.0000` | `1.0000` | `0.9706` | `0.6154` |

## Prompt 6 Footprint Measurements (`200` questions in `data/questions_test.csv`, CPU-only, offline)

| Date | Config (`H5_LLM_THREADS` / `H5_EMB_THREADS`) | `model_size_mb` | `peak_ram_mb` | `median_latency_ms_cpu` | `p95_latency_ms_cpu` | `mean_latency_ms_cpu` | `load_time_ms` | `torch` / `transformers` imported |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-16 | Phone-like (`2` / `1`) | `933.4` | `1409.8` | `2343.01` | `4352.49` | `1938.54` | `3426.2` | `False` / `False` |
| 2026-12-16 | Default (`4` / `2`) -> `submission/H5_footprint.json` | `933.4` | `1527.4` | `2184.55` | `4137.84` | `1784.71` | `3526.4` | `False` / `False` |
