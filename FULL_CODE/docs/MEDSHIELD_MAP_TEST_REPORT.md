# MedShield — Map Test Report (Phase E)

**Date:** 2026-12-18

| Check | Command | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| Frontend TypeScript | `npx tsc --noEmit` (in `FULL_CODE/frontend`) | `0` | `0` errors |
| Frontend Vitest Suite | `npx vitest run` (in `FULL_CODE/frontend`) | `0` | `20` files, `77 passed` (`5.61s`), including `offlineMap.test.ts` (`3 passed`) and `v2Phase4GeoPlanning.test.ts` (`2 passed`) |
| Frontend Production Build | `npm run build` (in `FULL_CODE/frontend`) | `0` | Built `dist/` cleanly |
| Full Backend Suite | `python -m pytest tests/ -q` (in `FULL_CODE`) | `0` | `497 passed in 92.30s` (`0` failed, `0` skipped) |
| Protected APK SHA-256 | `Get-FileHash app-debug.apk -Algorithm SHA256` | `0` | `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB` (unchanged) |
