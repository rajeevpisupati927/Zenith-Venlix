"""Standalone FastAPI application exposing Vidwan's Backend & Data Engineering endpoints.

Run locally from FULL_CODE/:
    uvicorn api.data_app:app --host 127.0.0.1 --port 8001
"""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.visit_routes import router as visit_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="Swasthya Saathi Data & Visit-List API",
        version="1.0.0",
        description=(
            "Offline, deterministic backend data API for Chandrapuri Block ASHA daily visit lists, "
            "households, and member context (synthetic hackathon data; fixed reference date 2026-10-26)."
        ),
    )
    allowed = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed,
        allow_methods=["GET"],
        allow_headers=["Content-Type"],
    )
    app.include_router(visit_router)
    return app


app = create_app()
