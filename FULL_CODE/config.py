"""Shared configuration and fixed constants for the H5 Backend & Data Engineering module."""

from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FULL_CODE_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
PROTOCOLS_DIR = DATA_DIR / "protocols"
SUBMISSION_DIR = ROOT / "submission"
SUBMISSION_DEV_DIR = ROOT / "submission_dev"

# Fixed reference date mandated by the problem statement and VIS-1.1.
# Never replace with date.today().
TODAY = date(2026, 10, 26)
TODAY_ISO = "2026-10-26"

VIS_PROTOCOL_PATH = PROTOCOLS_DIR / "09_VIS_daily_visit_list_rules.md"
EVALUATE_PATH = ROOT / "evaluate.py"
