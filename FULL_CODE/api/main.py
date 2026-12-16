"""Local offline FastAPI service for the Swasthya Saathi AI/RAG engine (Prompt 7).

Run locally from FULL_CODE/:
    uvicorn api.main:app --host 127.0.0.1 --port 8000

Kept cleanly separate from Vidwan's data service (api.data_app on port 8001).
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import Any

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from ai.pipeline import Assistant
from config import REFERRAL_FACILITY

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

NOTICE = (
    "Clinician-assisting tool based on the provided protocols. "
    "It does not replace the ANM or MO."
)


def _allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    origins = [o.strip() for o in raw.split(",") if o.strip() and o.strip() != "*"]
    return origins or ["http://localhost:3000", "http://127.0.0.1:3000"]


@lru_cache(maxsize=1)
def get_assistant() -> Assistant:
    """Create and reuse one shared offline Assistant instance across requests."""
    return Assistant(
        use_llm=os.getenv("USE_LLM", "1") == "1",
        require_human_approval=False,
    )


def _section_lookup(bot: Any) -> dict[str, dict]:
    by_id = getattr(bot, "by_id", None)
    if by_id:
        return by_id
    ret = getattr(bot, "ret", None)
    return getattr(ret, "by_id", {}) if ret is not None else {}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if os.getenv("H5_LAZY_LOAD", "0") != "1":
        get_assistant()
    yield


app = FastAPI(title="Swasthya Saathi AI", version="1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class AskIn(BaseModel):
    question: str | None = Field(default=None, description="Prompt 7 standard question field")
    question_text: str | None = Field(default=None, description="Frontend AIAskRequest question field")
    member_id: str | None = Field(default=None, max_length=64)

    @model_validator(mode="after")
    def _validate_question(self) -> "AskIn":
        raw = self.question_text if self.question_text is not None else self.question
        if raw is None or not raw.strip():
            raise ValueError("Provide a non-empty 'question' or 'question_text' (2 to 1000 characters).")
        trimmed = raw.strip()
        if len(trimmed) < 2 or len(trimmed) > 1000:
            raise ValueError("Question length must be between 2 and 1000 characters.")
        self.question = trimmed
        self.question_text = trimmed
        return self


class Citation(BaseModel):
    id: str
    title: str


class AskOut(BaseModel):
    answer_text: str
    cited_section_ids: list[str]
    citations: list[Citation]
    escalate: bool
    refused: bool
    route: str
    urgency: str | None = None
    category: str
    latency_ms: float
    notice: str
    redirect_target: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class HealthOut(BaseModel):
    status: str
    offline: bool


class SectionOut(BaseModel):
    id: str
    section_id: str
    title: str
    text: str
    content: str
    document: str = ""


@app.get("/v1/health", response_model=HealthOut)
def health() -> dict[str, Any]:
    return {"status": "ok", "offline": True}


@app.post("/v1/ask", response_model=AskOut)
def ask(body: AskIn, bot: Any = Depends(get_assistant)) -> dict[str, Any]:
    r = bot.ask(body.question)
    by_id = _section_lookup(bot)
    cited_ids = list(r["cited_section_ids"])
    cites = [
        {"id": sid, "title": by_id[sid]["title"]}
        for sid in cited_ids
        if sid in by_id
    ]
    category = r["category"]
    urgency = r.get("urgency")
    redirect_target = None
    if r.get("refused"):
        redirect_target = "PHC Medical Officer / Supervising ANM"
    elif r.get("escalate"):
        redirect_target = (
            "PHC Medical Officer (Same Day)"
            if urgency == "SAME_DAY_MO"
            else f"{REFERRAL_FACILITY} (108/102)"
        )

    return {
        "answer_text": r["answer_text"],
        "cited_section_ids": cited_ids,
        "citations": cites,
        "escalate": bool(r["escalate"]),
        "refused": bool(r["refused"]),
        "route": category,
        "urgency": urgency,
        "category": category,
        "latency_ms": float(r["latency_ms"]),
        "notice": NOTICE,
        "redirect_target": redirect_target,
        "metadata": {
            "route": category,
            "category": category,
            "urgency": urgency,
            "reason": r.get("reason", ""),
            "danger_hits": r.get("danger_hits", []),
            "member_id": body.member_id,
        },
    }


@app.get("/v1/sections/{sid}", response_model=SectionOut)
def section(sid: str, bot: Any = Depends(get_assistant)) -> dict[str, Any]:
    s = _section_lookup(bot).get(sid)
    if not s:
        raise HTTPException(status_code=404, detail="Unknown section")
    text = s.get("text", "")
    return {
        "id": s["id"],
        "section_id": s["id"],
        "title": s.get("title", ""),
        "text": text,
        "content": text,
        "document": s.get("doc", ""),
    }
