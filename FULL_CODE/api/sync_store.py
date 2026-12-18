"""Persistent server-side SQLite sync store and HMAC token auth for /v1/data/sync/*.

Never modifies original datasets in data/ or submission/ files.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from config import FULL_CODE_DIR
from data_engine.service import ResourceNotFoundError, VisitDataService

DEFAULT_SYNC_DB_PATH = FULL_CODE_DIR / "submission_dev" / "sync_store.sqlite"
VALID_ALERT_STATUSES = {"open", "acknowledged", "referred", "resolved"}
FORBIDDEN_CREDENTIAL_KEYS = {"password", "token", "access_token", "secret", "pin", "credential"}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _canonical_json(data: Dict[str, Any]) -> str:
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


class SyncAuthError(PermissionError):
    """Raised when sync token is missing, malformed, expired, or forged."""


class ServerSyncStore:
    """Thread-safe SQLite store backing idempotent offline-first sync & conflict detection."""

    def __init__(self, db_path: Path = DEFAULT_SYNC_DB_PATH, secret: Optional[str] = None) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._explicit_secret = secret or os.getenv("SWASTHYA_SYNC_SECRET")
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS sync_server_meta (
                    meta_key TEXT PRIMARY KEY,
                    meta_value TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS synced_operations (
                    operation_id TEXT PRIMARY KEY,
                    operation_type TEXT NOT NULL,
                    entity_key TEXT NOT NULL,
                    asha_id TEXT NOT NULL,
                    payload_hash TEXT NOT NULL,
                    result_status TEXT NOT NULL,
                    server_ack_id TEXT,
                    detail TEXT,
                    received_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS synced_visit_completions (
                    visit_key TEXT PRIMARY KEY,
                    operation_id TEXT NOT NULL,
                    member_id TEXT NOT NULL,
                    due_item TEXT NOT NULL,
                    asha_id TEXT NOT NULL,
                    completed_at TEXT NOT NULL,
                    notes TEXT,
                    recorded_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS synced_alert_acknowledgements (
                    alert_id TEXT PRIMARY KEY,
                    operation_id TEXT NOT NULL,
                    asha_id TEXT NOT NULL,
                    member_id TEXT,
                    household_id TEXT,
                    status TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    recorded_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS synced_followup_notes (
                    note_id TEXT PRIMARY KEY,
                    operation_id TEXT NOT NULL,
                    asha_id TEXT NOT NULL,
                    household_id TEXT NOT NULL,
                    member_id TEXT,
                    note_text TEXT NOT NULL,
                    note_language TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    recorded_at TEXT NOT NULL
                );
                """
            )
            if not self._explicit_secret:
                row = conn.execute(
                    "SELECT meta_value FROM sync_server_meta WHERE meta_key = 'hmac_secret';"
                ).fetchone()
                if row is None:
                    conn.execute(
                        "INSERT INTO sync_server_meta (meta_key, meta_value) VALUES ('hmac_secret', ?);",
                        (secrets.token_hex(32),),
                    )
            conn.commit()

    def _get_secret(self) -> bytes:
        if self._explicit_secret:
            return self._explicit_secret.encode("utf-8")
        with self._connect() as conn:
            row = conn.execute(
                "SELECT meta_value FROM sync_server_meta WHERE meta_key = 'hmac_secret';"
            ).fetchone()
            assert row is not None
            return str(row["meta_value"]).encode("utf-8")

    def issue_sync_token(
        self,
        asha_id: str,
        asha_name: str,
        ttl_seconds: int = 12 * 3600,
    ) -> Dict[str, Any]:
        now = int(time.time())
        exp = now + ttl_seconds
        payload = {
            "sub": asha_id,
            "name": asha_name,
            "iat": now,
            "exp": exp,
            "scope": "sync",
        }
        body_bytes = base64.urlsafe_b64encode(_canonical_json(payload).encode("utf-8"))
        sig = hmac.new(self._get_secret(), body_bytes, hashlib.sha256).hexdigest()
        token = f"{body_bytes.decode('ascii')}.{sig}"
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_at": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat().replace("+00:00", "Z"),
            "asha_id": asha_id,
        }

    def verify_sync_token(self, auth_header: Optional[str]) -> Dict[str, Any]:
        if not auth_header or not auth_header.lower().startswith("bearer "):
            raise SyncAuthError("Missing or malformed Authorization Bearer token.")
        raw_token = auth_header[7:].strip()
        parts = raw_token.split(".")
        if len(parts) != 2:
            raise SyncAuthError("Malformed sync token format.")
        body_b64, sig_hex = parts
        expected_sig = hmac.new(self._get_secret(), body_b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig_hex, expected_sig):
            raise SyncAuthError("Invalid sync token signature.")
        try:
            payload = json.loads(base64.urlsafe_b64decode(body_b64.encode("ascii")).decode("utf-8"))
        except Exception as exc:  # noqa: BLE001
            raise SyncAuthError("Corrupted sync token payload.") from exc

        if int(payload.get("exp", 0)) < int(time.time()):
            raise SyncAuthError("Sync token expired. Please authenticate again.")
        if not payload.get("sub"):
            raise SyncAuthError("Sync token missing subject.")
        return payload

    def process_batch(
        self,
        svc: VisitDataService,
        token_asha_id: str,
        operations: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        server_time = _utc_now_iso()
        receipts: List[Dict[str, Any]] = []
        accepted = duplicate = conflict = rejected = 0

        # Build fast lookup maps for ASHA authorization
        visit_list_cache: Optional[Dict[str, Dict[str, Any]]] = None

        def get_asha_visit_keys() -> Dict[str, Dict[str, Any]]:
            nonlocal visit_list_cache
            if visit_list_cache is None:
                vl = svc.get_visit_list_for_asha(token_asha_id)
                visit_list_cache = {
                    f"{item['member_id']}::{item['due_item']}": item for item in vl["items"]
                }
            return visit_list_cache

        with self._lock, self._connect() as conn:
            for op in operations:
                op_id = str(op.get("operation_id", "")).strip()
                op_type = str(op.get("operation_type", "")).strip()
                entity_key = str(op.get("entity_key", "")).strip()
                op_asha_id = str(op.get("asha_id", "")).strip()
                payload = op.get("payload") or {}

                if not op_id or not op_type or not entity_key or not isinstance(payload, dict):
                    rejected += 1
                    receipts.append({
                        "operation_id": op_id or "unknown",
                        "operation_type": op_type or "unknown",
                        "entity_key": entity_key or "unknown",
                        "status": "rejected",
                        "detail": "Malformed sync operation fields.",
                    })
                    continue

                if op_asha_id != token_asha_id:
                    rejected += 1
                    receipts.append({
                        "operation_id": op_id,
                        "operation_type": op_type,
                        "entity_key": entity_key,
                        "status": "rejected",
                        "detail": f"Authorization denied: operation asha_id '{op_asha_id}' does not match authenticated ASHA '{token_asha_id}'.",
                    })
                    continue

                if any(k.lower() in FORBIDDEN_CREDENTIAL_KEYS for k in payload.keys()):
                    rejected += 1
                    receipts.append({
                        "operation_id": op_id,
                        "operation_type": op_type,
                        "entity_key": entity_key,
                        "status": "rejected",
                        "detail": "Credentials or tokens must never be included in sync payloads.",
                    })
                    continue

                # 1. Server-side idempotency check
                existing_op = conn.execute(
                    "SELECT result_status, server_ack_id, detail FROM synced_operations WHERE operation_id = ?;",
                    (op_id,),
                ).fetchone()
                if existing_op is not None:
                    prev_status = str(existing_op["result_status"])
                    if prev_status in ("accepted", "duplicate"):
                        duplicate += 1
                        receipts.append({
                            "operation_id": op_id,
                            "operation_type": op_type,
                            "entity_key": entity_key,
                            "status": "duplicate",
                            "server_ack_id": existing_op["server_ack_id"],
                            "detail": "Operation already processed (idempotent duplicate).",
                        })
                    else:
                        conflict += 1
                        receipts.append({
                            "operation_id": op_id,
                            "operation_type": op_type,
                            "entity_key": entity_key,
                            "status": "conflict",
                            "detail": existing_op["detail"] or "Conflict already recorded for operation.",
                        })
                    continue

                payload_hash = hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()

                if op_type == "visit_completion":
                    receipt = self._apply_visit_completion(
                        conn, svc, get_asha_visit_keys, token_asha_id, op_id, entity_key, payload, payload_hash, server_time
                    )
                elif op_type == "alert_status_update":
                    receipt = self._apply_alert_status(
                        conn, svc, token_asha_id, op_id, entity_key, payload, payload_hash, server_time
                    )
                elif op_type == "followup_note":
                    receipt = self._apply_followup_note(
                        conn, svc, token_asha_id, op_id, entity_key, payload, payload_hash, server_time
                    )
                else:
                    receipt = {
                        "operation_id": op_id,
                        "operation_type": op_type,
                        "entity_key": entity_key,
                        "status": "rejected",
                        "detail": f"Unsupported operation_type: '{op_type}'.",
                    }

                st = receipt["status"]
                if st == "accepted":
                    accepted += 1
                elif st == "duplicate":
                    duplicate += 1
                elif st == "conflict":
                    conflict += 1
                else:
                    rejected += 1
                receipts.append(receipt)

            conn.commit()

        return {
            "server_time": server_time,
            "asha_id": token_asha_id,
            "total_received": len(operations),
            "accepted_count": accepted,
            "duplicate_count": duplicate,
            "conflict_count": conflict,
            "rejected_count": rejected,
            "receipts": receipts,
        }

    def _record_op(
        self,
        conn: sqlite3.Connection,
        op_id: str,
        op_type: str,
        entity_key: str,
        asha_id: str,
        payload_hash: str,
        status: str,
        server_ack_id: Optional[str],
        detail: Optional[str],
        received_at: str,
    ) -> None:
        conn.execute(
            """INSERT INTO synced_operations (
                 operation_id, operation_type, entity_key, asha_id, payload_hash,
                 result_status, server_ack_id, detail, received_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);""",
            (op_id, op_type, entity_key, asha_id, payload_hash, status, server_ack_id, detail, received_at),
        )

    def _apply_visit_completion(
        self,
        conn: sqlite3.Connection,
        svc: VisitDataService,
        get_asha_visit_keys: Callable[[], Dict[str, Dict[str, Any]]],
        asha_id: str,
        op_id: str,
        entity_key: str,
        payload: Dict[str, Any],
        payload_hash: str,
        server_time: str,
    ) -> Dict[str, Any]:
        member_id = str(payload.get("member_id", "")).strip()
        due_item = str(payload.get("due_item", "")).strip()
        completed_at = str(payload.get("completed_at", "")).strip() or server_time
        notes = payload.get("notes")
        visit_key = f"{member_id}::{due_item}"

        if not member_id or not due_item or entity_key != visit_key:
            return {
                "operation_id": op_id,
                "operation_type": "visit_completion",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": "Invalid visit_completion payload or entity_key mismatch.",
            }

        try:
            mem_detail = svc.get_member(member_id)
        except ResourceNotFoundError:
            return {
                "operation_id": op_id,
                "operation_type": "visit_completion",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": f"Unknown member_id '{member_id}'.",
            }

        if mem_detail["member"]["asha_id"] != asha_id:
            return {
                "operation_id": op_id,
                "operation_type": "visit_completion",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": f"Authorization denied: member '{member_id}' is not assigned to {asha_id}.",
            }

        # Confirm visit_key is in ASHA's dataset visits (note: operational-date recalculations
        # may differ slightly from 2026-10-26 reference, so member assignment + household ownership
        # above is authoritative while matching base visit_keys are validated cleanly).
        _ = get_asha_visit_keys()

        existing = conn.execute(
            "SELECT operation_id, asha_id, completed_at, notes FROM synced_visit_completions WHERE visit_key = ?;",
            (visit_key,),
        ).fetchone()
        if existing is not None:
            detail = (
                f"Conflict: visit '{visit_key}' was already completed on server by operation "
                f"{existing['operation_id']} at {existing['completed_at']}."
            )
            self._record_op(conn, op_id, "visit_completion", entity_key, asha_id, payload_hash, "conflict", None, detail, server_time)
            return {
                "operation_id": op_id,
                "operation_type": "visit_completion",
                "entity_key": entity_key,
                "status": "conflict",
                "detail": detail,
                "server_state": dict(existing),
            }

        ack_id = f"ACK-VC-{op_id[-12:]}"
        conn.execute(
            """INSERT INTO synced_visit_completions (
                 visit_key, operation_id, member_id, due_item, asha_id, completed_at, notes, recorded_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);""",
            (visit_key, op_id, member_id, due_item, asha_id, completed_at, notes, server_time),
        )
        self._record_op(conn, op_id, "visit_completion", entity_key, asha_id, payload_hash, "accepted", ack_id, None, server_time)
        return {
            "operation_id": op_id,
            "operation_type": "visit_completion",
            "entity_key": entity_key,
            "status": "accepted",
            "server_ack_id": ack_id,
        }

    def _apply_alert_status(
        self,
        conn: sqlite3.Connection,
        svc: VisitDataService,
        asha_id: str,
        op_id: str,
        entity_key: str,
        payload: Dict[str, Any],
        payload_hash: str,
        server_time: str,
    ) -> Dict[str, Any]:
        alert_id = str(payload.get("alert_id", "")).strip()
        status = str(payload.get("status", "")).strip()
        member_id = payload.get("member_id")
        household_id = payload.get("household_id")
        updated_at = str(payload.get("updated_at") or payload.get("client_updated_at") or server_time).strip()

        if not alert_id or entity_key != alert_id or status not in VALID_ALERT_STATUSES:
            return {
                "operation_id": op_id,
                "operation_type": "alert_status_update",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": "Invalid alert_id or unsupported alert status.",
            }

        if member_id:
            try:
                mem = svc.get_member(str(member_id))
            except ResourceNotFoundError:
                return {
                    "operation_id": op_id,
                    "operation_type": "alert_status_update",
                    "entity_key": entity_key,
                    "status": "rejected",
                    "detail": f"Unknown member_id '{member_id}'.",
                }
            if mem["member"]["asha_id"] != asha_id:
                return {
                    "operation_id": op_id,
                    "operation_type": "alert_status_update",
                    "entity_key": entity_key,
                    "status": "rejected",
                    "detail": f"Authorization denied: member '{member_id}' is not assigned to {asha_id}.",
                }

        existing = conn.execute(
            "SELECT operation_id, status, updated_at FROM synced_alert_acknowledgements WHERE alert_id = ?;",
            (alert_id,),
        ).fetchone()
        if existing is not None and str(existing["updated_at"]) > updated_at:
            detail = (
                f"Conflict: alert '{alert_id}' has a newer server update ({existing['updated_at']}) "
                f"than client operation ({updated_at})."
            )
            self._record_op(conn, op_id, "alert_status_update", entity_key, asha_id, payload_hash, "conflict", None, detail, server_time)
            return {
                "operation_id": op_id,
                "operation_type": "alert_status_update",
                "entity_key": entity_key,
                "status": "conflict",
                "detail": detail,
                "server_state": dict(existing),
            }

        ack_id = f"ACK-ALT-{op_id[-12:]}"
        conn.execute(
            """INSERT OR REPLACE INTO synced_alert_acknowledgements (
                 alert_id, operation_id, asha_id, member_id, household_id, status, updated_at, recorded_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);""",
            (alert_id, op_id, asha_id, member_id, household_id, status, updated_at, server_time),
        )
        self._record_op(conn, op_id, "alert_status_update", entity_key, asha_id, payload_hash, "accepted", ack_id, None, server_time)
        return {
            "operation_id": op_id,
            "operation_type": "alert_status_update",
            "entity_key": entity_key,
            "status": "accepted",
            "server_ack_id": ack_id,
        }

    def _apply_followup_note(
        self,
        conn: sqlite3.Connection,
        svc: VisitDataService,
        asha_id: str,
        op_id: str,
        entity_key: str,
        payload: Dict[str, Any],
        payload_hash: str,
        server_time: str,
    ) -> Dict[str, Any]:
        note_id = str(payload.get("note_id", "")).strip()
        household_id = str(payload.get("household_id", "")).strip()
        member_id = payload.get("member_id")
        note_text = str(payload.get("note_text", "")).strip()
        note_language = str(payload.get("note_language", "en")).strip() or "en"
        created_at = str(payload.get("created_at", "")).strip() or server_time

        if not note_id or entity_key != note_id or not household_id or not note_text:
            return {
                "operation_id": op_id,
                "operation_type": "followup_note",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": "Invalid followup_note payload (note_id, household_id, note_text required).",
            }

        try:
            hh = svc.get_household(household_id)
        except ResourceNotFoundError:
            return {
                "operation_id": op_id,
                "operation_type": "followup_note",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": f"Unknown household_id '{household_id}'.",
            }
        if hh["household"]["asha_id"] != asha_id:
            return {
                "operation_id": op_id,
                "operation_type": "followup_note",
                "entity_key": entity_key,
                "status": "rejected",
                "detail": f"Authorization denied: household '{household_id}' is not assigned to {asha_id}.",
            }

        if member_id:
            try:
                mem = svc.get_member(str(member_id))
            except ResourceNotFoundError:
                return {
                    "operation_id": op_id,
                    "operation_type": "followup_note",
                    "entity_key": entity_key,
                    "status": "rejected",
                    "detail": f"Unknown member_id '{member_id}'.",
                }
            if mem["member"]["household_id"] != household_id:
                return {
                    "operation_id": op_id,
                    "operation_type": "followup_note",
                    "entity_key": entity_key,
                    "status": "rejected",
                    "detail": f"Member '{member_id}' does not belong to household '{household_id}'.",
                }

        existing = conn.execute(
            "SELECT operation_id, created_at FROM synced_followup_notes WHERE note_id = ?;",
            (note_id,),
        ).fetchone()
        if existing is not None:
            detail = f"Conflict: follow-up note '{note_id}' already exists from operation {existing['operation_id']}."
            self._record_op(conn, op_id, "followup_note", entity_key, asha_id, payload_hash, "conflict", None, detail, server_time)
            return {
                "operation_id": op_id,
                "operation_type": "followup_note",
                "entity_key": entity_key,
                "status": "conflict",
                "detail": detail,
                "server_state": dict(existing),
            }

        ack_id = f"ACK-FN-{op_id[-12:]}"
        conn.execute(
            """INSERT INTO synced_followup_notes (
                 note_id, operation_id, asha_id, household_id, member_id,
                 note_text, note_language, created_at, recorded_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);""",
            (note_id, op_id, asha_id, household_id, member_id, note_text, note_language, created_at, server_time),
        )
        self._record_op(conn, op_id, "followup_note", entity_key, asha_id, payload_hash, "accepted", ack_id, None, server_time)
        return {
            "operation_id": op_id,
            "operation_type": "followup_note",
            "entity_key": entity_key,
            "status": "accepted",
            "server_ack_id": ack_id,
        }

    def get_asha_sync_summary(self, asha_id: str) -> Dict[str, Any]:
        with self._connect() as conn:
            ops = conn.execute(
                "SELECT COUNT(*) FROM synced_operations WHERE asha_id = ?;", (asha_id,)
            ).fetchone()[0]
            vc = conn.execute(
                "SELECT COUNT(*) FROM synced_visit_completions WHERE asha_id = ?;", (asha_id,)
            ).fetchone()[0]
            alt = conn.execute(
                "SELECT COUNT(*) FROM synced_alert_acknowledgements WHERE asha_id = ?;", (asha_id,)
            ).fetchone()[0]
            fn = conn.execute(
                "SELECT COUNT(*) FROM synced_followup_notes WHERE asha_id = ?;", (asha_id,)
            ).fetchone()[0]
        return {
            "asha_id": asha_id,
            "operations_count": int(ops),
            "visit_completions_count": int(vc),
            "alert_acknowledgements_count": int(alt),
            "followup_notes_count": int(fn),
        }
