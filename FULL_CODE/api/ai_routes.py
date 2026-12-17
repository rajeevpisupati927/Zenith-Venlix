"""FastAPI router wrapping Akhil's offline AI/RAG pipeline (/v1/health, /v1/ask, /v1/sections/{id}).

Matches the frontend HttpAIAdapter contract without modifying core clinical/danger/scope logic
in FULL_CODE/ai/*.
"""

from __future__ import annotations

import threading
import uuid
from functools import lru_cache
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Path as ApiPath
from pydantic import BaseModel, Field

from ai.pipeline import Assistant, load_section_lookup
from api.multilingual import detect_language, expand_for_pipeline, localize_reply
from config import INDEX, LLM_PATH

router = APIRouter(prefix="/v1", tags=["Swasthya Saathi AI Assistant"])

_ASK_LOCK = threading.Lock()


class AIHealthOut(BaseModel):
    status: str
    service: str
    offline: bool
    model: str
    llm_loaded: bool
    sections_count: int


class AIAskRequest(BaseModel):
    question_text: str = Field(..., min_length=1, max_length=2000)
    member_id: Optional[str] = Field(None, min_length=1, max_length=64)
    preferred_language: Optional[str] = Field(None, max_length=32)


class AIAskResponse(BaseModel):
    question_id: str
    answer_text: str
    cited_section_ids: List[str]
    escalate: bool
    refused: bool
    latency_ms: Optional[float] = None
    redirect_target: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class ProtocolSectionOut(BaseModel):
    section_id: str
    title: Optional[str] = None
    content: str
    document: Optional[str] = None


@lru_cache(maxsize=1)
def get_section_lookup() -> Dict[str, Dict[str, Any]]:
    return load_section_lookup(INDEX)


@lru_cache(maxsize=1)
def get_assistant() -> Assistant:
    return Assistant(use_llm=True, require_human_approval=False, index_dir=INDEX)


@router.get("/health", response_model=AIHealthOut)
def ai_health() -> AIHealthOut:
    sections = get_section_lookup()
    assistant = get_assistant()
    ans_obj = getattr(assistant, "ans", None) or getattr(assistant, "answerer", None)
    llm_loaded = getattr(ans_obj, "llm", None) is not None
    model_name = LLM_PATH.name if llm_loaded and LLM_PATH.exists() else "extractive-fallback"
    return AIHealthOut(
        status="ok",
        service="swasthya-saathi-ai",
        offline=True,
        model=model_name,
        llm_loaded=llm_loaded,
        sections_count=len(sections),
    )


@router.post("/ask", response_model=AIAskResponse)
def ask_assistant(payload: AIAskRequest) -> AIAskResponse:
    question = payload.question_text.strip()
    if not question:
        raise HTTPException(status_code=400, detail="question_text must not be empty.")

    lang = detect_language(question, payload.preferred_language)
    pipeline_question = expand_for_pipeline(question, lang)

    assistant = get_assistant()
    with _ASK_LOCK:
        result = assistant.ask(pipeline_question)

    cited = list(result.get("cited_section_ids") or result.get("source_ids") or [])
    refused = bool(result.get("refused", False))
    redirect_target = "Medical Officer / Supervising ANM (PHC/CHC)" if refused else None
    localized_answer, lang_meta = localize_reply(result, lang)

    metadata: Dict[str, Any] = {
        "status": result.get("status"),
        "category": result.get("category"),
        "urgency": result.get("urgency"),
        "reason": result.get("reason"),
        "danger_hits": result.get("danger_hits", []),
        "retrieval_scores": result.get("retrieval_scores", []),
        **lang_meta,
    }
    if payload.member_id:
        metadata["member_id"] = payload.member_id
    if redirect_target:
        metadata["redirect_target"] = redirect_target

    return AIAskResponse(
        question_id=f"q-{uuid.uuid4().hex[:12]}",
        answer_text=localized_answer,
        cited_section_ids=cited,
        escalate=bool(result.get("escalate", False)),
        refused=refused,
        latency_ms=result.get("latency_ms"),
        redirect_target=redirect_target,
        metadata=metadata,
    )


@router.get("/sections/{section_id}", response_model=ProtocolSectionOut)
def get_protocol_section(
    section_id: str = ApiPath(..., min_length=2, max_length=64),
) -> ProtocolSectionOut:
    sections = get_section_lookup()
    sec = sections.get(section_id)
    if sec is None:
        upper_id = section_id.strip().upper()
        for key, candidate in sections.items():
            if key.upper() == upper_id:
                sec = candidate
                break

    if sec is None:
        raise HTTPException(status_code=404, detail=f"Protocol section '{section_id}' not found.")

    return ProtocolSectionOut(
        section_id=str(sec.get("id", section_id)),
        title=sec.get("title"),
        content=str(sec.get("text", "")),
        document=sec.get("doc"),
    )
