# MedShield — Post-Removal Regression Report

**Date:** 2026-12-18

## 1. Tests Executed After Admin Removal
| Check | Command | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| Full Core Backend Suite | `python -m pytest tests/ -q` (in `FULL_CODE`) | `0` | `497 passed in 86.44s` (`0` failed, `0` skipped) |
| Core ASHA Frontend Typecheck | `npx tsc --noEmit` (in `FULL_CODE/frontend`) | `0` | `0` errors |
| Core ASHA Frontend Vitest | `npx vitest run` (in `FULL_CODE/frontend`) | `0` | `19` files, `74 passed` (`5.34s`) |
| HC-05 Submission Validation | `python -m scripts.validate_submission --split test` (in `FULL_CODE`) | `0` | `OK: 200 answers, format valid` |
| `data_app.py` Route Inventory | `create_app().openapi()['paths']` | `0` | `28` core paths (`/v1/data/*`, `/v1/emergency-call/*`), `0` `/admin` paths |
| `sync_store.sqlite` Inspection | Read-only `sqlite_master` check | `0` | All `11` sync tables preserved |
| Dangling Reference Scan | `Select-String` across `api/`, `ai/`, `data_engine/`, `scripts/`, `tests/` | `0` | `0` dangling Admin imports or `/v1/admin` references |

## 2. Tests Not Executed
- Android Gradle APK rebuild/install was intentionally **not** executed per the APK protection rule (existing APK SHA-256 verified unchanged at `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`).

## 3. Core Capabilities Verified via Executed Suites
- Offline SQLite & PBKDF2 ASHA authentication (`offlineSqliteAndAuth.test.ts`, `sqliteMigrations.test.ts`)
- VIS parity (`visParity.test.ts`: `39/39` dev truth & `346/346` submission parity)
- Offline AI/RAG, clinical danger escalation, protocol citations, multilingual & HC-05 tests (part of `497 passed` backend suite)
- OCR, follow-up tasks, geo planning, emergency SMS/call scripts, and idempotent offline sync (`v2Phase1`–`v2Phase5`, `stretchSyncAndVoice.test.ts`)
