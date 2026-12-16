# API & Data Contract Specification (HC-05 · Swasthya Saathi)

> **Contract Status Separation**
> 1. **Locked Submission CSV Contract (`H5_visit_list.csv`):** Fixed by `evaluate.py` and `09_VIS_daily_visit_list_rules.md` (`VIS-6.2`).
> 2. **Proposed Backend Data API (`/v1/data/*`):** Owned and implemented by **Vidwan** in `FULL_CODE/api/visit_routes.py`. **Awaiting final confirmation from Rajeev (Frontend) and Akhil (AI/Backend merge).** Not yet integrated into Rajeev's frontend.
> 3. **AI/ML Endpoints (`/v1/ask`, `/v1/sections/{id}`, `/v1/health`):** Owned exclusively by **Akhil**. Not implemented or modified in Vidwan's module.

---

## 1. Locked Submission CSV Contract (`submission/H5_visit_list.csv`)

- **Format:** UTF-8 CSV with header `member_id,due_item,priority` (exact column names & order, no extra columns).
- **Rows:** 1 row per `(member_id, due_item)` pair that is `overdue`, `due_today`, or `due_this_week` on `2026-10-26`; members with nothing due have no row.
- **Constraints:** `priority` ∈ `{1, 2, 3}`; no empty cells; no duplicate `(member_id, item_key(due_item))`; exact VIS item codes.

```csv
member_id,due_item,priority
M-0VOH6K5B,Sugar-followup,1
M-2XKHSE3N,MUAC-check,2
M-7K3IEVIL,MUAC-check,3
```

---

## 2. Proposed Backend Data API (`/v1/data/*`, Vidwan Ownership)

Base URL (standalone local dev): `http://127.0.0.1:8001`  
Router prefix: `/v1/data` (mount-ready for Akhil's FastAPI `api/main.py` without path collisions).

### 2.1 `GET /v1/data/health`
Returns operational metadata for the data service (no internal file paths).
- **Parameters:** None
- **200 Response:**
```json
{
  "status": "ok",
  "service": "swasthya-saathi-data-engine",
  "reference_date": "2026-10-26",
  "offline": true,
  "synthetic_data_only": true,
  "counts": {
    "ashas": 5,
    "households": 500,
    "members": 2234,
    "visit_list_items": 346
  }
}
```

### 2.2 `GET /v1/data/ashas`
Lists all ASHA workers and their assigned villages, household counts, and member counts.
- **Parameters:** None
- **200 Response:**
```json
{
  "reference_date": "2026-10-26",
  "total": 5,
  "ashas": [
    {
      "asha_id": "ASHA-KQXR",
      "asha_name": "Malti Devi",
      "villages": ["Navagaon Khurd", "Sitapahari"],
      "households_count": 90,
      "members_count": 400
    }
  ]
}
```

### 2.3 `GET /v1/data/visit-list`
Retrieves the prioritized daily visit list for a specific ASHA worker on `2026-10-26`.
- **Query Parameters:**
  - `asha_id` (`string`, **required**, length 2–32): e.g. `ASHA-096P`
  - `priority` (`integer`, optional): `1`, `2`, or `3`
  - `status` (`string`, optional): `overdue`, `due_today`, or `due_this_week`
  - `village` (`string`, optional, length 1–64): must belong to the ASHA's assigned villages
- **Field Types (`VisitItemOut`):**
  - `member_id` (`string`), `member_name` (`string`), `household_id` (`string`), `house_no` (`string`), `village` (`string`), `asha_id` (`string`)
  - `due_item` (`string` — exact VIS code), `priority` (`int` `1|2|3`), `status` (`string`), `due_date` (`string|null` ISO `YYYY-MM-DD`, `null` if blank check date), `is_high_risk` (`boolean`), `source_section` (`string`), `rule_id` (`string`)
- **Example Request:** `GET /v1/data/visit-list?asha_id=ASHA-096P&priority=1`
- **200 Response:**
```json
{
  "reference_date": "2026-10-26",
  "asha": {
    "asha_id": "ASHA-096P",
    "asha_name": "Sunaina Devi",
    "villages": ["Amrapur"],
    "households_count": 106,
    "members_count": 478
  },
  "filters": {"priority": 1, "status": null, "village": null},
  "total_items": 5,
  "unique_members_due": 5,
  "summary_by_priority": {"1": 5, "2": 0, "3": 0},
  "summary_by_status": {"overdue": 2, "due_today": 3, "due_this_week": 0},
  "items": [
    {
      "member_id": "M-9HOQGUM5",
      "member_name": "Mukesh Gupta",
      "household_id": "HH-J7KSQI",
      "house_no": "AM-108",
      "village": "Amrapur",
      "asha_id": "ASHA-096P",
      "due_item": "MUAC-check",
      "priority": 1,
      "status": "overdue",
      "due_date": "2026-09-18",
      "is_high_risk": true,
      "source_section": "VIS-5.2",
      "rule_id": "VIS-5.2:MUAC-check"
    }
  ]
}
```
- **Error Responses:**
  - `400 Bad Request`: `{"detail": "priority must be one of [1, 2, 3], got 9"}` (or invalid `status` / unassigned `village`)
  - `404 Not Found`: `{"detail": "Unknown asha_id: 'ASHA-NOPE'"}`
  - `422 Unprocessable Entity`: missing/malformed `asha_id` query parameter

### 2.4 `GET /v1/data/households`
Lists households with `due_items_count` and `highest_priority` (`1|2|3|null`), optionally filtered by `asha_id` or `village`.
- **Query Parameters:** `asha_id` (`string`, optional), `village` (`string`, optional)
- **Error Responses:** `404 Not Found` if `asha_id` does not exist.

### 2.5 `GET /v1/data/households/{household_id}`
Returns household profile, all household members (`due_items_count`, `highest_priority`), and all applicable `due_items` for that household.
- **Path Parameter:** `household_id` (`string`, required, length 2–32)
- **Error Responses:** `404 Not Found` (`{"detail": "Unknown household_id: '...'"}`), `422` if path length invalid.

### 2.6 `GET /v1/data/members/{member_id}`
Returns cleaned member profile (missing clinical values preserved as `null`) and `due_items` (`[]` if no items due).
- **Path Parameter:** `member_id` (`string`, required, length 2–32)
- **Error Responses:** `404 Not Found` (`{"detail": "Unknown member_id: '...'"}`).

---

## 3. AI/ML Endpoints (Akhil Ownership — Reference Only)

Per the team guide, Akhil owns:
- `POST /v1/ask`
- `GET /v1/sections/{id}`
- `GET /v1/health`

Vidwan's module does **not** define or modify those routes.
