# MedShield Admin Dashboard — Removal Inventory (Phase A)

**Date:** 2026-12-18  
**Baseline APK SHA-256:** `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`

## 1. Safe to Remove (Admin-Only)
| Category | Paths |
| :--- | :--- |
| **Admin Web Frontend** | `FULL_CODE/admin_web/` (`src/`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `.env.production.example`, `dist/`, `node_modules/`) |
| **Admin Backend Modules** | `FULL_CODE/api/admin_app.py`, `FULL_CODE/api/admin_auth.py`, `FULL_CODE/api/admin_bootstrap.py`, `FULL_CODE/api/admin_routes.py`, `FULL_CODE/api/admin_store.py` |
| **Admin Config Templates** | `FULL_CODE/.env.admin.example` |
| **Admin Database Files** | `FULL_CODE/submission_dev/admin_store.sqlite`, `admin_store.sqlite-shm`, `admin_store.sqlite-wal` (and `protocol_vault/` if present) |
| **Admin Backend Tests** | `FULL_CODE/tests/test_admin_announcements.py`, `test_admin_auth_and_registry.py`, `test_admin_governance_phase4d.py`, `test_admin_monitoring_and_devices.py`, `test_admin_phase6a_remediation.py`, `test_admin_phase6c_hardening.py`, `test_admin_protocols.py`, `test_admin_system_config.py` |
| **Admin Documentation** | All `FULL_CODE/docs/ADMIN_DASHBOARD_*.md` files (Phases 0–8 reports, specs, audits, runbooks) |

## 2. Shared Files Requiring Selective Cleanup
| File | Selective Change |
| :--- | :--- |
| `FULL_CODE/api/data_app.py` | Remove `from api.admin_routes import router as admin_router` and `app.include_router(admin_router)`. Preserve `visit_router`, `voice_call_router`, `CORSMiddleware`, and exception handlers. |

## 3. Core Application Dependencies — Must Preserve
- `FULL_CODE/frontend/` (Android/Capacitor ASHA/ANM app, offline SQLite, AI/OCR/voice/SMS/call/VIS)
- `FULL_CODE/ai/`, `FULL_CODE/data_engine/`, `FULL_CODE/scripts/`, `FULL_CODE/gateway/`
- `FULL_CODE/api/visit_routes.py`, `FULL_CODE/api/sync_store.py`, `FULL_CODE/api/voice_call_routes.py`, `FULL_CODE/api/voice_call_service.py`, `FULL_CODE/api/multilingual.py`
- `FULL_CODE/submission_dev/sync_store.sqlite`, `submission/`, `data/`, `models/`, `README.md`
- Non-Admin docs (`FULL_CODE/docs/HC05_*.md`, `FULL_CODE/docs/MEDSHIELD_*` except Admin removal reports)
