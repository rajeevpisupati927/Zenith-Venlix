"""Backward-compatible wrapper re-exporting the canonical AI FastAPI app (`api.main`).

Canonical startup command (from FULL_CODE/):
    uvicorn api.main:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

from api.main import app, create_app

__all__ = ["app", "create_app"]
