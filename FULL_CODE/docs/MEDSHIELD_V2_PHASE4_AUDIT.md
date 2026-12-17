# MEDSHIELD V2 — PHASE 4 AUDIT & ARCHITECTURE PLAN
## Offline Geographic Household Planning

**Date:** 2026-12-17  
**Branch:** `feat/android-native-ai-and-sqlite-repair`  
**Audit Scope:** Existing households, SQLite v6 schema, sync architecture, Capacitor Android dependencies, offline map/routing feasibility, licensing, storage cost, and ownership boundaries.

---

## 1. Existing System Audit Findings
1. **Household Dataset (`data/households.csv` & `FULL_CODE/frontend/public/offline/data_package.v1.json`):**
   - Contains `500` synthetic households across `6` villages (`household_id`, `village`, `asha_id`, `house_no`, `head_member_id`, `head_name`, `members_count`).
   - **Zero geographic coordinate columns exist.** Every household must start cleanly as **`LOCATION_MISSING`**; coordinates are never inferred or fabricated from village names, house numbers, or IDs.
2. **SQLite & Sync Foundation (`src/storage/schema.ts`, `sqliteDriver.ts`, `syncEngine.ts`, `api/sync_store.py`):**
   - Currently at **`CURRENT_SCHEMA_VERSION = 6`**.
   - Authoritative transactional migrations run inside `runMigrations(db)` with `expandSyncQueueCheckIfNeeded` preserving all prior `sync_queue` rows safely via temporary table copy-swap.
   - Server sync store (`ServerSyncStore`) performs HMAC bearer verification, ASHA ownership checks, payload SHA-256 idempotency, and versioned conflict rejection.
3. **UI & Navigation (`src/roles/roleRegistry.ts`, `AshaRoutes.tsx`, `HouseholdsPage.tsx`, `HouseholdDetailsPage.tsx`):**
   - `BottomNavigation.tsx` renders the first 5 primary items (`Home`, `Visits`, `Houses`, `AI Chat`, `Alerts`); adding `/asha/map` cleanly to `AshaRoutes.tsx`, `Sidebar.tsx`, and a prominent button on `HouseholdsPage.tsx` preserves existing mobile bottom navigation layout without crowding tabs.
4. **Android Permissions & Dependencies (`package.json`, `AndroidManifest.xml`):**
   - Uses Capacitor `9.2.0` (`@capacitor/camera@9.0.1`, `@capacitor/local-notifications@9.0.0`, etc.). No geolocation or mapping package is installed yet.
   - `@capacitor/geolocation@^9.0.0` matches `@capacitor/core@^9.2.0` and requires `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` in `AndroidManifest.xml` for offline device GNSS fixes (zero internet dependency).

---

## 2. Offline Map & Road-Network Feasibility Investigation
1. **MapLibre (`maplibre-gl@6.22.0`, BSD-3-Clause) & Offline Street Tiles:**
   - MapLibre GL JS can render vector/raster tiles offline **only** if bundled `.mbtiles`/`.pmtiles` regional tile extracts are packaged locally.
   - Bundling OpenStreetMap rural district street tiles (zoom levels 0–16) adds ~`250 MB–1.8 GB` onto an APK already sized at `1.11 GiB` (`app-debug.apk`), and no lawful pre-cut OSM district `.pmtiles`/`.mbtiles` dataset exists in the repository.
   - Silently pointing MapLibre at an online tile URL breaks airplane-mode operation and violates Phase 4 constraints.
   - **Decision:** Implement an interactive **100% offline Interactive Spatial Coordinate Canvas (`OfflineHouseholdMapCanvas`)** projecting verified WGS84 `(lat, lng)` coordinates into local tangent-plane metres with interactive pan, zoom (`+`/`-`/`Reset`/`Fit`), metre scale bar, group hulls, clinical priority pins (`P1`/`P2`/`P3`), route sequence lines, and separate unplotted `LOCATION_MISSING`/`UNVERIFIED` lists. Report honestly that **no street basemap tiles are bundled**.
2. **Offline Road-Network Routing vs. Straight-Line Geodesic:**
   - Offline road-network routing (OSRM / GraphHopper) requires prebuilt OSM road graphs (~`300–900 MB` + native routing engine) unavailable in the workspace.
   - **Decision:** Use documented **WGS84 Haversine great-circle distance** (`R = 6,371.0 km`) and label every measurement explicitly as **"Straight-line distance (not road distance)"**. Never call online routing APIs.

---

## 3. Clinical Priority Preservation Guarantee
- Active VIS priorities (`P1 > P2 > P3 > None`) continue to come unmodified from the V1/V2 Phase 1 `UNAPPROVED_DRAFT` VIS pipeline.
- Route planning orders households strictly **within clinical priority tiers**: all active **`P1`** verified-location stops ordered geographically (nearest-neighbor heuristic + safe intra-tier 2-opt refinement) first, followed by **`P2`**, followed by **`P3`**, followed by no-due households. Geographic optimization never demotes or delays a higher clinical priority stop.

---

## 4. Target Ownership Plan
- **Vidwan:** `src/types/domain.ts`, `src/utils/geospatial.ts`, SQLite **Migration v7** (`schema.ts`, `sqliteDriver.ts`), `offlineDataService.ts`, `syncEngine.ts`, FastAPI `sync_store.py` & `visit_routes.py`, parity/sync/priority tests.
- **Rajeev:** `@capacitor/geolocation@9.0.0`, `AndroidManifest.xml` location permissions, `src/services/location/offlineLocationService.ts`, `OfflineHouseholdMapCanvas.tsx`, `FieldMapPage.tsx`, `HouseholdDetailsPage.tsx` GPS capture/verify section, `HouseholdsPage.tsx` navigation entry, `dataAdapter.ts`/`dataService.ts`.
- **Akhil (Preserved Untouched):** `FULL_CODE/ai/*`, `ai_routes.py`, `rules_bundle.json`, `index/`, protocols, and datasets remain untouched.
