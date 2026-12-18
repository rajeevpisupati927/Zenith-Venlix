# MedShield — Map UI/UX Audit (Phase A)

**Date:** 2026-12-18  
**Scope:** Read-only audit of `OfflineHouseholdMapCanvas.tsx`, `FieldMapPage.tsx`, `offlineLocationService.ts`, `geospatial.ts`, `global.css`, `AndroidManifest.xml`, and `v2Phase4GeoPlanning.test.ts`.

---

## 1. Current Implementation
- **Map Provider / Architecture:** MedShield uses a custom 100% offline SVG WGS84 tangent-plane coordinate plotter (`FULL_CODE/frontend/src/components/household/OfflineHouseholdMapCanvas.tsx`, viewBox `680x400`) rather than Leaflet/MapLibre/Google Maps. It plots `VERIFIED` household GPS points (`HouseholdLocationOut`), group centroid halos (`GeoGroupOut`), active straight-line route polylines (`RouteStopOut`), and a straight-line scale bar.
- **Screen & Route:** Mounted at `/asha/field-maps` (`FieldMapPage.tsx`, `AshaRoutes.tsx`), with a `Navigate` alias from `/asha/map`.
- **Location & Permissions:** `captureOfflineDeviceGps()` in `offlineLocationService.ts` uses `@capacitor/geolocation` on native Android (with `navigator.geolocation` fallback) and `validateCoordinates()` to reject `(0, 0)` Null Island.
- **Existing Tests:** `v2Phase4GeoPlanning.test.ts` tests coordinate validation, Haversine distance, connected-component clustering, priority-safe routing (`P1 > P2 > P3`), and SQLite persistence, **but has zero UI/component tests for `OfflineHouseholdMapCanvas` or `FieldMapPage`**.

---

## 2. Identified Problems & Limitations
1. **No Pinch-to-Zoom or Wheel Zoom:** `OfflineHouseholdMapCanvas.tsx` only tracks single-pointer `dragRef` (`onPointerDown/Move/Up`) for panning. Multi-touch pinch-to-zoom on Android and `touch-action: none` are missing, so vertical/horizontal touch gestures conflict with page scrolling.
2. **Missing Navigation Controls:** Toolbar has `+`, `−`, and `Fit` (which actually only resets `zoom=1, pan={0,0}` rather than fitting all/filtered markers to the viewport). There is **no Current Location (My Location) button**, **no dedicated Reset View vs. Fit All distinction**, and **no zoom limits indicator or keyboard/accessible pan/zoom**.
3. **No Zoom-Based Marker Clustering or Overlap Handling:** All `VERIFIED` markers render individually at every zoom level. Closely spaced households overlap and obscure labels/taps (`r=9` circle = 18px SVG units, smaller than 44–48px comfortable Android tap targets).
4. **No Map State Persistence:** Navigating to `/asha/households/:id` and returning resets `zoom`, `pan`, `selectedHouseholdId`, and active filters.
5. **Missing Map CSS Classes:** `OfflineHouseholdMapCanvas.tsx` uses `.ss-geo-map-wrap`, `.ss-geo-map-toolbar`, `.ss-geo-map-svg`, `.ss-geo-legend`, and `.ss-dot`, which are **not defined in `global.css`** (resulting in unstyled layout, unconstrained SVG sizing, and no `touch-action: none` or responsive mobile viewport height).
6. **Limited Filters & Search:** `FieldMapPage.tsx` has no village filter, household search, visit-status filter (e.g. Pending/Due vs. No Due Items, P1/P2/P3), verification-status toggle, or Clear All Filters button on the map.
7. **Compact Selection Panel & Clutter:** The header + safety banner + 3 summary badges occupy significant vertical space above the map on mobile screens, and the selected household panel cannot be explicitly dismissed (`Close` button missing).
8. **Offline Tile Limitation (Honest Assessment):** Because MedShield uses an offline WGS84 coordinate canvas with zero external tile servers, **street/satellite basemap tiles are intentionally absent** (works 100% offline with zero network dependency, and missing street tiles never block household records).

---

## 3. Performance Bottlenecks
- `routePolyline` and marker projections recalculate on every `pan` pixel delta inside React render without separating pan/zoom transforms or memoizing cluster computations.
- Unbounded DOM `<g>` node rendering for all markers when zoomed out.

---

## 4. Proposed Improvements (Phases B–D)
1. **CSS & Mobile-First Viewport (`global.css`, `OfflineHouseholdMapCanvas.tsx`):** Define `.ss-geo-map-*` styles with `touch-action: none`, comfortable mobile height (`clamp(300px, 52vh, 480px)`), high-contrast floating/compact controls (`>= 40px` tap targets), and responsive layout without horizontal overflow.
2. **Navigation & State Persistence (`OfflineHouseholdMapCanvas.tsx`, `FieldMapPage.tsx`):**
   - Multi-touch pinch-to-zoom (`PointerEvent` active-pointer map) + wheel zoom + smooth panning.
   - Dedicated `+`, `−`, `Fit All`, `Reset`, and `My Location` (uses `captureOfflineDeviceGps()` cleanly without excessive background polling) controls.
   - Persist `zoom`, `pan`, `selectedHouseholdId`, and filter state in `sessionStorage` keyed by `ashaId`.
3. **Zoom-Aware Marker Clustering & Legend (`OfflineHouseholdMapCanvas.tsx`):**
   - Screen-space grid clustering at low zoom levels (`zoom < 1.8`) that expands when tapped or zoomed in, showing individual markers at higher zoom.
   - Larger hit targets (invisible 22px radius hit circle around crisp visible pin), clear selected ring, consistent legend matching existing `VisitPriority` (`P1 Urgent`, `P2 Routine`, `P3 Follow-up`, `No Due Items`, plus `Current GPS` and `Cluster`).
4. **Filters, Search & Compact Selection Card (`FieldMapPage.tsx`):**
   - Search by household ID / house no / head name, filter by Village, Visit Priority/Status, Geo Group, and `Clear Filters` button.
   - Compact dismissible (`Close`) selected household card with `Open Household` navigation and zero unnecessary beneficiary medical PII.

---

## 5. Files to Modify
- `FULL_CODE/frontend/src/theme/global.css` (map layout, controls, legend, responsive mobile rules)
- `FULL_CODE/frontend/src/components/household/OfflineHouseholdMapCanvas.tsx` (pinch-zoom, pan, clustering, fit-all, my-location marker, hit targets, legend)
- `FULL_CODE/frontend/src/roles/asha/FieldMapPage.tsx` (compact header, search/filters, clear-all, dismissible info card, state persistence, GPS location button)
- `FULL_CODE/frontend/src/components/household/__tests__/offlineMap.test.tsx` (new UI/interaction tests)
- `FULL_CODE/docs/MEDSHIELD_MAP_IMPLEMENTATION_REPORT.md` & `MEDSHIELD_MAP_TEST_REPORT.md` (final deliverables)
