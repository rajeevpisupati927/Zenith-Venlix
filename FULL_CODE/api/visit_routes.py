"""FastAPI router for Vidwan's Backend & Data Engineering endpoints (/v1/data/*).

Isolated cleanly under /v1/data so it never collides with Akhil's AI module endpoints
(/v1/ask, /v1/sections/{id}, /v1/health) and can be mounted into a combined app later.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Dict, List, Optional

from fastapi import APIRouter, HTTPException, Path as ApiPath, Query
from pydantic import BaseModel, Field

from data_engine.service import (
    AuthenticationError,
    InvalidFilterError,
    ResourceNotFoundError,
    VisitDataService,
)

router = APIRouter(prefix="/v1/data", tags=["Visit List & Household Data"])


class ErrorDetail(BaseModel):
    detail: str


class ServiceCounts(BaseModel):
    ashas: int
    households: int
    members: int
    visit_list_items: int


class DataHealthOut(BaseModel):
    status: str
    service: str
    reference_date: str
    offline: bool
    synthetic_data_only: bool
    counts: ServiceCounts


class AshaOut(BaseModel):
    asha_id: str
    asha_name: str
    villages: List[str]
    households_count: int
    members_count: int


class AshaListOut(BaseModel):
    reference_date: str
    total: int
    ashas: List[AshaOut]


class VisitItemOut(BaseModel):
    member_id: str
    member_name: str
    household_id: str
    house_no: str
    village: str
    asha_id: str
    due_item: str
    priority: int
    status: str
    due_date: Optional[str] = None
    is_high_risk: bool
    source_section: str
    rule_id: str


class VisitListOut(BaseModel):
    reference_date: str
    asha: AshaOut
    filters: Dict[str, Optional[object]]
    total_items: int
    unique_members_due: int
    summary_by_priority: Dict[str, int]
    summary_by_status: Dict[str, int]
    items: List[VisitItemOut]


class HouseholdSummaryOut(BaseModel):
    household_id: str
    house_no: str
    village: str
    asha_id: str
    asha_name: str
    head_member_id: str
    head_name: str
    members_count: int
    due_items_count: Optional[int] = None
    highest_priority: Optional[int] = None


class HouseholdListOut(BaseModel):
    reference_date: str
    total: int
    households: List[HouseholdSummaryOut]


class HouseholdMemberSummaryOut(BaseModel):
    member_id: str
    name: str
    relation: str
    sex: str
    dob: Optional[str] = None
    pregnant: Optional[str] = None
    ncd_condition: Optional[str] = None
    due_items_count: int
    highest_priority: Optional[int] = None


class HouseholdDetailOut(BaseModel):
    reference_date: str
    household: HouseholdSummaryOut
    members: List[HouseholdMemberSummaryOut]
    due_items: List[VisitItemOut]


class MemberProfileOut(BaseModel):
    member_id: str
    name: str
    relation: str
    sex: str
    dob: Optional[str] = None
    age_days: Optional[int] = None
    household_id: str
    house_no: str
    village: str
    asha_id: str
    asha_name: str
    pregnant: Optional[str] = None
    lmp_date: Optional[str] = None
    edd: Optional[str] = None
    anc_visits_count: int
    last_anc_bp: Optional[str] = None
    last_hb_gdl: Optional[float] = None
    td_booster_eligible: Optional[str] = None
    td_doses: Dict[str, Optional[str]]
    place_of_delivery: Optional[str] = None
    birth_weight_kg: Optional[float] = None
    hbnc_visits_done: List[int]
    child_vaccines: Dict[str, Optional[str]]
    last_muac_cm: Optional[float] = None
    last_muac_date: Optional[str] = None
    bilateral_pitting_oedema: Optional[str] = None
    ncd_condition: Optional[str] = None
    last_bp_check_date: Optional[str] = None
    last_bp_reading: Optional[str] = None
    last_sugar_check_date: Optional[str] = None
    last_rbs_mg_dl: Optional[float] = None


class MemberDetailOut(BaseModel):
    reference_date: str
    member: MemberProfileOut
    due_items_count: int
    due_items: List[VisitItemOut]


class AshaLoginRequest(BaseModel):
    asha_id: str = Field(..., min_length=2, max_length=32, description="ASHA ID from ashas.csv, e.g. ASHA-096P")
    asha_name: str = Field(..., min_length=2, max_length=100, description="ASHA Name from ashas.csv, e.g. Sunaina Devi")


class AuthenticatedUserOut(BaseModel):
    id: str
    identifier: str
    display_name: str
    role: str
    asha_id: str
    assigned_villages: List[str]
    households_count: int
    members_count: int


class AshaLoginOut(BaseModel):
    reference_date: str
    user: AuthenticatedUserOut


@lru_cache(maxsize=1)
def get_service() -> VisitDataService:
    """Singleton lazy-loaded data service for FastAPI routes."""
    return VisitDataService()


@router.post(
    "/auth/login",
    response_model=AshaLoginOut,
    responses={401: {"model": ErrorDetail}},
)
def login_asha(payload: AshaLoginRequest) -> AshaLoginOut:
    svc = get_service()
    try:
        res = svc.authenticate_asha(asha_id=payload.asha_id, asha_name=payload.asha_name)
    except AuthenticationError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    return AshaLoginOut(**res)


@router.get("/health", response_model=DataHealthOut)
def data_health() -> DataHealthOut:
    return DataHealthOut(**get_service().health())


@router.get("/ashas", response_model=AshaListOut)
def list_ashas() -> AshaListOut:
    svc = get_service()
    ashas = svc.list_ashas()
    return AshaListOut(reference_date=svc.health()["reference_date"], total=len(ashas), ashas=ashas)


@router.get(
    "/visit-list",
    response_model=VisitListOut,
    responses={400: {"model": ErrorDetail}, 404: {"model": ErrorDetail}},
)
def get_visit_list(
    asha_id: str = Query(..., min_length=2, max_length=32, description="ASHA worker ID, e.g. ASHA-096P"),
    priority: Optional[int] = Query(None, description="Optional priority filter: 1, 2, or 3"),
    status: Optional[str] = Query(None, description="Optional status filter: overdue, due_today, or due_this_week"),
    village: Optional[str] = Query(None, min_length=1, max_length=64, description="Optional village filter"),
) -> VisitListOut:
    svc = get_service()
    try:
        res = svc.get_visit_list_for_asha(asha_id=asha_id, priority=priority, status=status, village=village)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except InvalidFilterError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return VisitListOut(**res)


@router.get(
    "/households",
    response_model=HouseholdListOut,
    responses={404: {"model": ErrorDetail}},
)
def list_households(
    asha_id: Optional[str] = Query(None, min_length=2, max_length=32),
    village: Optional[str] = Query(None, min_length=1, max_length=64),
) -> HouseholdListOut:
    svc = get_service()
    try:
        rows = svc.list_households(asha_id=asha_id, village=village)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return HouseholdListOut(reference_date=svc.health()["reference_date"], total=len(rows), households=rows)


@router.get(
    "/households/{household_id}",
    response_model=HouseholdDetailOut,
    responses={404: {"model": ErrorDetail}},
)
def get_household(
    household_id: str = ApiPath(..., min_length=2, max_length=32),
) -> HouseholdDetailOut:
    svc = get_service()
    try:
        res = svc.get_household(household_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return HouseholdDetailOut(**res)


@router.get(
    "/members/{member_id}",
    response_model=MemberDetailOut,
    responses={404: {"model": ErrorDetail}},
)
def get_member(
    member_id: str = ApiPath(..., min_length=2, max_length=32),
) -> MemberDetailOut:
    svc = get_service()
    try:
        res = svc.get_member(member_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return MemberDetailOut(**res)
