# MedShield — Admin Dashboard Removal Report

**Date:** 2026-12-18  
**Repository:** `C:\Users\VIDWAN\Documents\Zenith-venlix`

## 1. Recovery Backup
- **External Backup Location:** `C:\Users\VIDWAN\Documents\Zenith-venlix-admin-backup-20261218` (outside repository, never uploaded or committed).
- **Backup Integrity:** `111` Admin-specific source, test, config, DB, and doc files copied with structure preserved; every file's SHA-256 matched source and was recorded in `SHA256SUMS.txt` (`BACKUP_OK`).

## 2. Removed Admin-Specific Directories & Files (`82` top-level removals)
- **Directory:** `FULL_CODE/admin_web/` (including `src/`, `dist/`, `node_modules/`, `package*.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `.env.production.example`)
- **Backend Modules (`FULL_CODE/api/`):** `admin_app.py`, `admin_auth.py`, `admin_bootstrap.py`, `admin_routes.py`, `admin_store.py`
- **Config Template:** `FULL_CODE/.env.admin.example`
- **Admin Database Files (`FULL_CODE/submission_dev/`):** `admin_store.sqlite`, `admin_store.sqlite-shm`, `admin_store.sqlite-wal`
- **Admin Backend Tests (`FULL_CODE/tests/`):** `test_admin_announcements.py`, `test_admin_auth_and_registry.py`, `test_admin_governance_phase4d.py`, `test_admin_monitoring_and_devices.py`, `test_admin_phase6a_remediation.py`, `test_admin_phase6c_hardening.py`, `test_admin_protocols.py`, `test_admin_system_config.py`
- **Admin Documentation (`FULL_CODE/docs/`):** All `ADMIN_DASHBOARD_*.md` files (Phases 0–8 reports, specs, audits, and runbooks)

## 3. Shared Files Selectively Modified
- `FULL_CODE/api/data_app.py`: Removed `from api.admin_routes import router as admin_router` and `app.include_router(admin_router)`. Preserved `visit_router`, `voice_call_router`, `CORSMiddleware`, and exception handlers.

## 4. Preserved Core Components
- `FULL_CODE/frontend/` (Android/Capacitor/React ASHA app), `FULL_CODE/ai/`, `FULL_CODE/data_engine/`, `FULL_CODE/scripts/`, `FULL_CODE/gateway/`
- `FULL_CODE/api/visit_routes.py`, `sync_store.py`, `voice_call_routes.py`, `voice_call_service.py`, `multilingual.py`
- `FULL_CODE/submission_dev/sync_store.sqlite` (all 11 sync tables intact)
- `submission/`, `data/`, `models/`, `README.md`, and core `FULL_CODE/docs/` (HC-05 & Android reports)

## 5. APK & Git Verification
- **Protected APK (`FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`) SHA-256:**
  - Before: `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`
  - After: `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB` (unchanged)
- **Git:** Zero commits, zero pushes, all pre-existing uncommitted ASHA/Android/AI/submission changes preserved.
