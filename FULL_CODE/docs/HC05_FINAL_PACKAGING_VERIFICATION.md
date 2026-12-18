# HC-05 Final Packaging Verification

**Verification Date:** `2026-12-19`  
**Output Directory:** `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\`  
**Final ZIP Path:** `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\teamID_H5.zip`

---

## 1. Snapshot & Fresh-Clone Construction

- **Source:** Working-tree approved files (`429` files) — including staged, unstaged, and required untracked files (`FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb`, `.env.example`, `FULL_CODE/gateway/*`, `FULL_CODE/api/voice_call_*.py`, `FULL_CODE/api/audio/villages/*.wav`, Android plugins `EmergencyCallPlugin.java`, `GsmGatewayPlugin.java`, `LocalSyncRelayPlugin.java`, and `FULL_CODE/docs/*`).
- **Excluded from Snapshot & ZIP:**
  - `notebooks/01_eda_and_vis_profiling.ipynb` (old duplicate notebook path removed)
  - `data/`, `models/`, `.env`, `.venv/`, `venv/`, `node_modules/`, `dist/`, `build/`, `.gradle/`, `__pycache__/`, `.pytest_cache/`
  - `*.onnx`, `*.gguf`, `*.pyc`, `vosk-model-small-*`, `*.sqlite*`, `*.db*`
  - `submission_dev/`, `submission_dev_rag/`, `score.json`, `debug_outputs/`, `scratch/`
- **Isolated Git Repo & Fresh Clone:**
  1. Initialized temporary Git repo in `snapshot/`, committed `429` files.
  2. Cloned into `fresh_clone/` and `fresh_clone_zip/` (clean untouched clone for ZIP generation).
  3. Verified `0` forbidden files present.

---

## 2. Fresh-Clone Validation Results

1. **Bare Fresh Clone (no `data/` or `models/`):**
   - `python -m pytest tests/ -q` -> `355 passed, 34 skipped` (plus `106 errors, 5 failed` in tests requiring local `data/` or `models/`).
2. **Fresh Clone with Legitimate `data/` and `models/` Linked:**
   - `python -m scripts.validate_submission --split test` -> **`OK: 200 answers, format valid`**
   - `python -m pytest tests/test_phase1_loader.py -q` -> **`6 passed in 2.43s`** (verifies `FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb` at new path).

---

## 3. Final ZIP Verification

- **ZIP File:** `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\teamID_H5.zip`
- **ZIP Size:** `5,106,113` bytes (`4.87 MiB`)
- **ZIP SHA-256:** `40A85670D339970F76014B4E5B7CE36118D95512EC41422FB2EA71DF44710F4C`
- **Total Entries:** `429` (`429` unique; `0` duplicates; `0` absolute paths; `0` forbidden files)
- **Required Deliverables Present:**
  - `README.md`, `.gitignore`, `.env.example`
  - `submission/H5_answers.jsonl` (`200` lines, UTF-8, no BOM)
  - `submission/H5_visit_list.csv` (`346` data rows, UTF-8, no BOM)
  - `submission/H5_footprint.json` (`597.6` MB, `1110.0` MB peak RAM, `3713.88` ms median CPU, `offline: true`)
  - `FULL_CODE/notebooks/01_eda_and_vis_profiling.ipynb`
- **Extracted ZIP Validation (`extracted_zip/`):**
  - `python -m scripts.validate_submission --split test` -> **`OK: 200 answers, format valid`**
