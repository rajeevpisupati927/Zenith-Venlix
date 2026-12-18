# HC-05 Post-Akhil Integration Gap Register

**Date:** 2026-12-18

| ID | Severity | Component | Finding | Status |
|---|---|---|---|---|
| **GAP-01** | Low | `FULL_CODE/tests/test_phase1_loader.py` | `test_eda_notebook_is_valid_json_and_executable` (line 104) checks `ROOT / "FULL_CODE" / "notebooks" / "01_eda_and_vis_profiling.ipynb"`, whereas the notebook is at `ROOT / "notebooks" / "01_eda_and_vis_profiling.ipynb"` (per `README.md` line 78). Causes 1 failure in `pytest tests/ -q` (499 passed, 1 failed). | **OPEN** (test path mismatch only; runtime unaffected) |
| **GAP-02** | Info | `https://zenith-2k26.vercel.app/problem-statements/?id=HC-05` | Browser subagent could not attach to Chrome (`DevToolsActivePort` ENOENT). Official requirements were verified instead from the repository's `PACK_README.md` and `evaluate.py`. | **MITIGATED** |
| **GAP-03** | Info | Hidden Test Evaluation | Hidden truth for the 200 test questions (`data/questions_test.csv`) and 450 test households is not in the pack. Dev score (`0.9956`) applies strictly to the 40 dev questions and 50 dev households. | **DISCLOSED** |
