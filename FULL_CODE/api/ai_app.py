"""Standalone FastAPI application exposing Akhil's AI/RAG Assistant endpoints.

Run locally from FULL_CODE/:
    uvicorn api.ai_app:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.ai_routes import router as ai_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="Swasthya Saathi AI/RAG Assistant API",
        version="1.0.0",
        description=(
            "Offline-capable 6-gate clinical AI/RAG assistant for ASHA workers "
            "(deterministic danger sign escalation, out-of-scope refusal, hybrid E5+BM25 retrieval, Qwen2.5-0.5B)."
        ),
    )
    allowed = [
        o.strip()
        for o in os.getenv(
            "ALLOWED_ORIGINS",
            "https://localhost,capacitor://localhost,http://localhost,http://localhost:3000,http://127.0.0.1:3000",
        ).split(",")
        if o.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.exception_handler(FileNotFoundError)
    async def missing_index_handler(_request: Request, exc: Exception) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"detail": f"AI index or model asset not found: {exc}"},
        )

    app.include_router(ai_router)
    return app


app = create_app()
