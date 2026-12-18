"""Write OpenAPI schema for teammates without loading full ML weights.

Usage (from FULL_CODE/):
    python -m scripts.export_openapi
"""

from __future__ import annotations

import json
import os

os.environ["H5_LAZY_LOAD"] = "1"

from api.main import app  # noqa: E402
from config import ROOT  # noqa: E402


def main() -> int:
    out = ROOT / "FULL_CODE" / "api" / "openapi.json"
    out.write_text(json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
