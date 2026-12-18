# MEDSHIELD V2 — PHASE 4 IMPLEMENTATION REPORT
## Offline Geographic Household Planning

**Date:** 2026-12-17  
**Branch (Uncommitted / No Push):** `feat/android-native-ai-and-sqlite-repair`  
**Ownership Boundaries Preserved:**  
- **Vidwan:** Geographic data contracts, Haversine geodesic & priority-safe clustering/routing engine (`geospatial.ts`), SQLite **Migration v7**, offline persistence, and FastAPI sync/conflict handling.
- **Rajeev:** `@capacitor/geolocation@9.0.0`, `AndroidManifest.xml` location permissions, `offlineLocationService.ts`, interactive offline spatial coordinate plotter (`OfflineHouseholdMapCanvas.tsx`), `HouseholdLocationCard.tsx`, `FieldMapPage.tsx`, routing, and UI integration.
- **Akhil (Preserved Untouched):** `FULL_CODE/ai/*`, `ai_routes.py`, `rules_bundle.json`, `index/`, `data/`, and `submission/` remain untouched (`git status --short` = empty).

---

## 1. Implementation Summary

### A. Offline Household GPS Capture & Verification (`LOCATION_MISSING` Safe Default)
- Added `@capacitor/geolocation@9.0.0` and `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` permissions to [AndroidManifest.xml](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml).
- [offlineLocationService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/location/offlineLocationService.ts) acquires high-accuracy hardware GNSS coordinates offline without online geocoders or logging precise coordinates.
- Households without verified records default cleanly to `LOCATION_MISSING`. Null Island `(0, 0)`, out-of-range coordinates, invalid accuracy, and unauthorized cross-ASHA edits are rejected by `validateCoordinates` and SQLite transactional guards.
- Manual corrections (`captureSource: 'manual_correction'`) require an authorized assigned ASHA + explicit reason, start as `UNVERIFIED`, transition only via explicit `verifyHouseholdLocation` (`VERIFIED` / `REJECTED`), and append immutable records to `household_location_audit`.

### B. Interactive Offline Household Map (`OfflineHouseholdMapCanvas`)
- [OfflineHouseholdMapCanvas.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/OfflineHouseholdMapCanvas.tsx) renders an interactive, zero-network SVG local-tangent coordinate map with pointer pan, button zoom (`+`/`-`/`Fit`), dynamic straight-line distance scale bar, color-coded priority markers (`P1`/`P2`/`P3`/none), cluster halos, ordered route polylines, and click-to-select household actions.
- Households without verified coordinates (`LOCATION_MISSING`, `UNVERIFIED`) are listed separately in [FieldMapPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/FieldMapPage.tsx).

### C. Deterministic Geographic Grouping
- `clusterVerifiedHouseholds` in [geospatial.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/geospatial.ts) executes deterministic connected-components clustering strictly over `VERIFIED` coordinates using Haversine straight-line distance (`0.5`, `1`, `2`, `5 km` configurable radius), keeping missing/unverified households strictly excluded.
- ASHA workers can inspect group membership and manually reassign verified households between groups (`moveHouseholdToGeoGroup`), marking manual overrides persistently.

### D. Priority-Safe Offline Route Planning
- `buildPrioritySafeRouteSequence` uses exact spherical Haversine (`EARTH_RADIUS_KM = 6371.0`) straight-line distances and orders stops strictly within immutable clinical priority tiers:
  **`All active P1` -> `All active P2` -> `All active P3` -> `No due items`** (nearest-neighbor within each tier).
- Clinical priority tiers are never altered or demoted; VIS rules remain `UNAPPROVED_DRAFT`.
- Saved routes persist offline (`route_plan`, `route_stop`, `route_audit_log`), support manual stop reordering (`Up`/`Down` recomputing straight-line leg distances), `VISITED`/`SKIPPED` tracking, and route history selection.

### E. SQLite Migration v7 & FastAPI Sync
- Bumped `CURRENT_SCHEMA_VERSION = 7` in [schema.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/schema.ts) and updated `expandSyncQueueCheckIfNeeded` in [sqliteDriver.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/sqliteDriver.ts) to support `'household_location_upsert'`, `'geo_group_upsert'`, and `'route_plan_upsert'` while preserving all v1–v6 tables and rows.
- Extended [sync_store.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/sync_store.py) and [visit_routes.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/visit_routes.py) with `synced_household_locations`, `synced_geo_groups`, `synced_route_plans`, idempotent retries, version-based conflict rejection, `(0, 0)` server guardrails, and authenticated `GET /v1/data/geo/locations` & `/v1/data/geo/routes`.

---

## 2. Files Created & Modified

### Created
- [MEDSHIELD_V2_PHASE4_AUDIT.md](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/docs/MEDSHIELD_V2_PHASE4_AUDIT.md)
- [geospatial.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/geospatial.ts)
- [offlineLocationService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/location/offlineLocationService.ts)
- [OfflineHouseholdMapCanvas.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/OfflineHouseholdMapCanvas.tsx)
- [HouseholdLocationCard.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/HouseholdLocationCard.tsx)
- [FieldMapPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/FieldMapPage.tsx)
- [v2Phase4GeoPlanning.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/v2Phase4GeoPlanning.test.ts)
- [test_v2_phase4_geo_sync.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/tests/test_v2_phase4_geo_sync.py)

### Modified
- [package.json](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/package.json), `package-lock.json`, [AndroidManifest.xml](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml), and Capacitor-synced Android build files (`capacitor.settings.gradle`, `app/capacitor.build.gradle`, `capacitor.config.json`)
- [domain.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/types/domain.ts)
- [schema.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/schema.ts), [sqliteDriver.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/sqliteDriver.ts), [offlineDataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/offlineDataService.ts), [syncEngine.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/syncEngine.ts)
- [dataAdapter.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataAdapter.ts), [dataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataService.ts)
- [roleRegistry.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/roleRegistry.ts), [NavIcon.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/navigation/NavIcon.tsx), [AshaRoutes.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/AshaRoutes.tsx), [HouseholdsPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/HouseholdsPage.tsx), [HouseholdDetailsPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/HouseholdDetailsPage.tsx), [global.css](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/theme/global.css)
- [sync_store.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/sync_store.py), [visit_routes.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/visit_routes.py)
- [sqliteMigrations.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/sqliteMigrations.test.ts)

---

## 3. Automated Test & Build Results
- **`npx tsc --noEmit`:** **PASS** (exit `0`).
- **`npx vitest run`:** **11 passed (11)** test files / **41 passed (41)** tests (`0` failures), including SQLite v1–v7 migrations (Test I preserving v6 `scanned_document`), coordinate validation, `LOCATION_MISSING` defaults, clustering, priority-safe route ordering (`P1 > P2 > P3`), manual route reordering, reopen persistence, VIS parity (`39/39` & `346/346`), and sync queue integration.
- **`npm run build && npx cap sync android`:** **PASS** (`7` Android Capacitor plugins synced, including `@capacitor/geolocation@9.0.0`).
- **`python -m pytest tests -q`:** **324 passed in 84.67s** (`0` failures), including `test_phase4_geo_location_group_route_sync_idempotency_and_conflicts`.
- **Android Debug APK (`.\gradlew.bat :app:assembleDebug --no-daemon`):** **PASS** (`BUILD SUCCESSFUL in 2m 55s`).
- **APK Size & Delta:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk` = **`1,199,659,548` bytes (`1.1173 GiB`)**, delta **`+12,051,355` bytes (`+11.49 MiB`)** vs Phase 3 (`1,187,608,193` bytes).

---

## 4. Honest Limitations, Licensing & Unresolved Hardware Verification
1. **No Offline Street Tiles / Road-Network Routing:** As documented in `MEDSHIELD_V2_PHASE4_AUDIT.md`, no `.pmtiles`/`.mbtiles` street basemap or offline OSRM/GraphHopper road graph is bundled (to avoid adding `250 MB – 1.8 GB` onto an already `1.12 GiB` APK and avoid unverified external map dependencies). Distances are explicitly labeled **Haversine straight-line distances (km)**. No external tile servers or commercial map SDKs are contacted.
2. **Licensing:** `@capacitor/geolocation@9.0.0` (MIT), Lucide icons (ISC). No proprietary map SDK keys.
3. **Physical Android Phase 4 GPS & UI Verification (Pending):** Phase 4 APK has not yet been installed or exercised on the Moto G64 5G (`ZA222MJZQZ`) to verify live GNSS satellite acquisition speed/accuracy in Airplane Mode or interactive touch pan/zoom inside `FieldMapPage`. Stopping after implementation and automated verification for your review.
