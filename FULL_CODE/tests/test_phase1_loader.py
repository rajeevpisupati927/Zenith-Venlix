"""Phase 1 tests: workspace layout, gitignore safety, dataset loading, and profiling."""

from __future__ import annotations

import json
from datetime import date

from config import DATA_DIR, ROOT, TODAY, TODAY_ISO, VIS_PROTOCOL_PATH
from data_engine.loader import (
    load_ashas,
    load_dev_visit_truth,
    load_household_register,
    load_households,
    parse_dated_code_list,
    parse_semicolon_list,
    profile_datasets,
)


def test_fixed_reference_date():
    assert TODAY == date(2026, 10, 26)
    assert TODAY_ISO == "2026-10-26"


def test_required_resources_and_gitignore():
    assert DATA_DIR.is_dir()
    assert VIS_PROTOCOL_PATH.is_file()
    assert (ROOT / "evaluate.py").is_file()
    assert (ROOT / "baseline" / "baseline.py").is_file()
    assert (ROOT / "submission").is_dir()

    gitignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
    lines = [line.strip() for line in gitignore.splitlines() if line.strip() and not line.strip().startswith("#")]
    assert "data/" in lines or "/data/" in lines
    assert "*.csv" not in lines


def test_parsers_do_not_invent_data():
    assert parse_semicolon_list("") == []
    assert parse_semicolon_list("3;7;14") == ["3", "7", "14"]
    assert parse_dated_code_list("") == []
    parsed = parse_dated_code_list("BCG:2026-09-27;OPV-0:2026-09-27")
    assert [(e.raw_code, e.date_str) for e in parsed] == [
        ("BCG", "2026-09-27"),
        ("OPV-0", "2026-09-27"),
    ]


def test_datasets_load_and_preserve_mappings():
    ashas = load_ashas()
    households = load_households()
    register = load_household_register()
    dev_truth, dev_scope = load_dev_visit_truth()

    assert len(ashas) == 5
    assert len(households) == 500
    assert len(register) == 2234
    assert len(dev_truth) == 39
    assert len(dev_scope) == 229

    # Multi-village ASHA mapping check
    multi = ashas[ashas["asha_id"] == "ASHA-KQXR"].iloc[0]
    assert multi["village_list"] == ["Navagaon Khurd", "Sitapahari"]


def test_profiling_summary_metrics():
    summary = profile_datasets()
    assert summary["register_rows"] == 2234
    assert summary["unique_members"] == 2234
    assert summary["unique_households"] == 500
    assert summary["village_mismatches"] == 0
    assert summary["asha_mismatches"] == 0
    assert summary["household_count_mismatches"] == 0
    assert summary["raw_vaccine_code_variants"] == 96
    assert summary["duplicate_vaccine_rows"] == 6
    assert summary["bp_zero_placeholder_rows"] == 3
    assert summary["bp_spaced_rows"] == 5


def test_eda_notebook_is_valid_json_and_executable():
    nb_path = ROOT / "notebooks" / "01_eda_and_vis_profiling.ipynb"
    assert nb_path.is_file()
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    assert nb["nbformat"] == 4
    code_cells = [c for c in nb["cells"] if c["cell_type"] == "code"]
    assert len(code_cells) >= 5

    # Execute notebook code cells in non-interactive mode (Agg backend) to confirm zero errors
    import matplotlib
    matplotlib.use("Agg")
    ns = {}
    for cell in code_cells:
        src = "".join(cell["source"])
        exec(compile(src, str(nb_path), "exec"), ns)
    assert len(ns["register"]) == 2234
