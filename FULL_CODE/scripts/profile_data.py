"""CLI script to run Phase 1 dataset loading and profiling."""

from __future__ import annotations

import json

from config import TODAY_ISO
from data_engine.loader import profile_datasets


def main() -> None:
    summary = profile_datasets()
    summary["reference_date"] = TODAY_ISO
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
