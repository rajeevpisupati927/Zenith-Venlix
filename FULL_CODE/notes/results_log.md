# Dev Evaluation Results Log

Numbers below are copied verbatim from `evaluate.py` output.

| Date | Change | Primary Score | Gate | Escalation Recall | False Escalation Rate | Refusal Accuracy | Citation Accuracy | Key Fact Coverage | Visit List Score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-16 | Baseline (`baseline/baseline.py --split dev`) | `0.3068` | `FAIL` (`recall condition FAILED`: 4 of 10 missed) | `0.6000` | `0.0333` | `0.8667` | `0.3529` | `0.4118` | `0.6154` |
| 2026-12-16 | Prompt 2C (`scripts.gate_patch_baseline --split dev`, `ai/danger.py` over baseline) | `0.7679` | `PASS` | `1.0000` | `0.0000` | `0.8667` | `0.5588` | `0.4118` | `0.6154` |
