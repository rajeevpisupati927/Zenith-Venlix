"""Tests for FastAPI offline-first sync queue endpoints (/v1/data/sync/*)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from api import visit_routes
from api.data_app import create_app
from api.sync_store import ServerSyncStore
from data_engine.service import VisitDataService


def _pick_asha_fixtures():
    svc = VisitDataService()
    ashas = svc.list_ashas()
    a1 = ashas[0]["asha_id"]
    a1_name = ashas[0]["asha_name"]
    a2 = ashas[1]["asha_id"]
    a2_name = ashas[1]["asha_name"]
    vl1 = svc.get_visit_list_for_asha(a1)
    vl2 = svc.get_visit_list_for_asha(a2)
    return svc, (a1, a1_name, vl1["items"][0]), (a2, a2_name, vl2["items"][0])


def test_sync_auth_idempotency_conflicts_and_authorization(tmp_path, monkeypatch):
    svc, (a1, a1_name, v1), (a2, _a2_name, v2) = _pick_asha_fixtures()
    store = ServerSyncStore(db_path=tmp_path / "sync_store.sqlite", secret="test-sync-secret")
    monkeypatch.setattr(visit_routes, "get_service", lambda: svc)
    monkeypatch.setattr(visit_routes, "get_sync_store", lambda: store)

    client = TestClient(create_app())

    # 1. Invalid token request fails 401
    bad_tok = client.post("/v1/data/sync/token", json={"asha_id": a1, "asha_name": "Wrong Name"})
    assert bad_tok.status_code == 401

    # 2. Unauthenticated / forged sync rejected 401
    assert client.post("/v1/data/sync", json={"operations": []}).status_code == 401
    assert (
        client.post(
            "/v1/data/sync",
            headers={"Authorization": "Bearer invalid.token"},
            json={"operations": []},
        ).status_code
        == 401
    )

    # 3. Valid sync token
    tok_res = client.post("/v1/data/sync/token", json={"asha_id": a1, "asha_name": a1_name})
    assert tok_res.status_code == 200
    token = tok_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Cross-ASHA sync status check returns 403
    assert client.get(f"/v1/data/sync/status?asha_id={a2}", headers=headers).status_code == 403

    # 4. Sync visit completion + alert status + Telugu follow-up note
    visit_key = f"{v1['member_id']}::{v1['due_item']}"
    alert_id = f"VIS-HR-{v1['member_id']}"
    batch1 = {
        "operations": [
            {
                "operation_id": "OP-VC-1",
                "operation_type": "visit_completion",
                "entity_key": visit_key,
                "asha_id": a1,
                "payload": {
                    "completion_id": "VC-1",
                    "visit_key": visit_key,
                    "member_id": v1["member_id"],
                    "due_item": v1["due_item"],
                    "asha_id": a1,
                    "completed_at": "2026-12-16T10:00:00Z",
                    "notes": "గర్భిణి పరీక్ష పూర్తయింది",
                },
            },
            {
                "operation_id": "OP-ALT-1",
                "operation_type": "alert_status_update",
                "entity_key": alert_id,
                "asha_id": a1,
                "payload": {
                    "alert_id": alert_id,
                    "asha_id": a1,
                    "member_id": v1["member_id"],
                    "household_id": v1["household_id"],
                    "status": "acknowledged",
                    "updated_at": "2026-12-16T10:05:00Z",
                },
            },
            {
                "operation_id": "OP-FN-1",
                "operation_type": "followup_note",
                "entity_key": "FN-1",
                "asha_id": a1,
                "payload": {
                    "note_id": "FN-1",
                    "asha_id": a1,
                    "household_id": v1["household_id"],
                    "member_id": v1["member_id"],
                    "note_text": "మందులు సమయానికి తీసుకుంటున్నారు",
                    "note_language": "te",
                    "created_at": "2026-12-16T10:10:00Z",
                },
            },
        ]
    }
    res1 = client.post("/v1/data/sync", headers=headers, json=batch1)
    assert res1.status_code == 200
    b1 = res1.json()
    assert b1["accepted_count"] == 3
    assert b1["duplicate_count"] == 0
    assert b1["conflict_count"] == 0
    assert b1["rejected_count"] == 0

    # 5. Re-submitting same operation_ids is idempotent (duplicate, no double rows)
    res_dup = client.post("/v1/data/sync", headers=headers, json=batch1)
    assert res_dup.status_code == 200
    assert res_dup.json()["duplicate_count"] == 3
    assert res_dup.json()["accepted_count"] == 0

    summary = client.get(f"/v1/data/sync/status?asha_id={a1}", headers=headers).json()
    assert summary["visit_completions_count"] == 1
    assert summary["alert_acknowledgements_count"] == 1
    assert summary["followup_notes_count"] == 1

    # 6. Conflict & authorization & credential rejection
    edge_batch = {
        "operations": [
            {
                "operation_id": "OP-VC-CONFLICT",
                "operation_type": "visit_completion",
                "entity_key": visit_key,
                "asha_id": a1,
                "payload": {
                    "completion_id": "VC-2",
                    "visit_key": visit_key,
                    "member_id": v1["member_id"],
                    "due_item": v1["due_item"],
                    "asha_id": a1,
                    "completed_at": "2026-12-16T11:00:00Z",
                },
            },
            {
                "operation_id": "OP-ALT-STALE",
                "operation_type": "alert_status_update",
                "entity_key": alert_id,
                "asha_id": a1,
                "payload": {
                    "alert_id": alert_id,
                    "asha_id": a1,
                    "member_id": v1["member_id"],
                    "status": "open",
                    "updated_at": "2026-12-16T09:00:00Z",
                },
            },
            {
                "operation_id": "OP-UNAUTH-HH",
                "operation_type": "followup_note",
                "entity_key": "FN-UNAUTH",
                "asha_id": a1,
                "payload": {
                    "note_id": "FN-UNAUTH",
                    "asha_id": a1,
                    "household_id": v2["household_id"],
                    "note_text": "Should fail authorization",
                },
            },
            {
                "operation_id": "OP-SPOOF-ASHA",
                "operation_type": "followup_note",
                "entity_key": "FN-SPOOF",
                "asha_id": a2,
                "payload": {
                    "note_id": "FN-SPOOF",
                    "asha_id": a2,
                    "household_id": v2["household_id"],
                    "note_text": "Spoofed ASHA",
                },
            },
            {
                "operation_id": "OP-CRED-LEAK",
                "operation_type": "followup_note",
                "entity_key": "FN-CRED",
                "asha_id": a1,
                "payload": {
                    "note_id": "FN-CRED",
                    "asha_id": a1,
                    "household_id": v1["household_id"],
                    "note_text": "note",
                    "password": "should-never-be-synced",
                },
            },
        ]
    }
    res2 = client.post("/v1/data/sync", headers=headers, json=edge_batch)
    assert res2.status_code == 200
    r2 = res2.json()
    assert r2["conflict_count"] == 2
    assert r2["rejected_count"] == 3
    by_id = {r["operation_id"]: r for r in r2["receipts"]}
    assert by_id["OP-VC-CONFLICT"]["status"] == "conflict"
    assert by_id["OP-ALT-STALE"]["status"] == "conflict"
    assert by_id["OP-UNAUTH-HH"]["status"] == "rejected"
    assert by_id["OP-SPOOF-ASHA"]["status"] == "rejected"
    assert by_id["OP-CRED-LEAK"]["status"] == "rejected"
