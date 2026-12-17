# MEDSHIELD V2 PHASE 4 — PHYSICAL ANDROID VERIFICATION REPORT

**Date:** 2026-12-17  
**Target Device:** Motorola Moto G64 5G (`moto g64 5G`, ADB serial `ZA222MJZQZ`)  
**Package:** `org.chandrapuri.swasthyasaathi` (`MedShield`, `versionCode=1`, `versionName=1.0`)  
**APK:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk` (**`1,199,659,548` bytes / `1.1173 GiB`**)  
**Branch (Uncommitted / No Push):** `feat/android-native-ai-and-sqlite-repair`  

---

## Overall Result: **PASS (with noted P3-cohort and interactive AI/Voice caveats)**
Every core Phase 4 requirement — safe `adb install -r`, offline authentication, SQLite **v7** transactional upgrade, offline Airplane Mode GPS capture (`android-gnss` `±100 m`) + manual verification, `LOCATION_MISSING` isolation, interactive pan/zoom/pin-selection canvas, geographic clustering, Haversine straight-line distance labeling, priority-preserving route generation (`P1 → P2 → No due` on ASHA-RRR5's active household cohort), manual stop reordering, `am force-stop` route persistence, and Airplane Mode isolation — **PASSED** on the Moto G64 5G.

---

## 1. Tests 1–18 Verification Matrix

| # | Check | Status | Measured Device Evidence |
|---|---|---|---|
| 1 | Verify ADB connection & device info | **PASS** | `ZA222MJZQZ` (`device`), `moto g64 5G`, Android `15` (API `35`), `arm64-v8a`, `108G` available storage (`231G` total), `location_mode=3` |
| 2 | Install Phase 4 APK safely (`adb install -r`) | **PASS** | Checked pre-existing package (`versionCode=1`, `versionName=1.0`, `signatures:[ae2b2513]`); ran `adb -s ZA222MJZQZ install -r` (`Performing Streamed Install -> Success`) without clearing data |
| 3 | Verify offline login & existing households | **PASS** | `ASHA-RRR5` (`authSource: 'offline_sqlite'`) preserved across install; SQLite migrations `[1,2,3,4,5,6,7]` applied cleanly; `92` assigned households, `143` visits (`11` P1, `129` P2, `3` P3), `3` OCR docs, and `4` pre-existing `sync_queue` items intact |
| 4 | Open Field Map & Routes | **PASS** | Tapped `Field Map & Routes` from `#/asha/households` -> navigated cleanly to `#/asha/map` (`Offline Field Map & Route Planning`) |
| 5 | Test location permission handling | **PASS** | Initial `Geolocation.checkPermissions()` = `prompt`; clicking `Capture Offline GPS` requested `['location','coarseLocation']`, user granted -> `granted` (`ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION`) |
| 6 | Capture actual GPS coordinates with internet disabled | **PASS** | Enabled Airplane Mode (`airplane=1, wifi=0`, `Network.connected=false`). Clicking `Capture Offline GPS` on `HH-014Q8O` acquired real `android-gnss` fix in `45,655.5 ms` as `UNVERIFIED`, then explicit `Verify Location` click promoted it to `VERIFIED` (`version: 2`, audits `CAPTURED_GPS` + `VERIFIED`). *Precise coordinates omitted for privacy.* *(Also discovered & fixed a 20s cold indoor GNSS timeout bug in `offlineLocationService.ts` -> 45s + balanced fallback.)* |
| 7 | Verify location accuracy & timestamps | **PASS** | Real capture recorded `accuracy_m: 100`, `captured_at: 2026-12-17T02:09:24.464Z`, `verified_by: ASHA-RRR5`, `verified_at: 2026-12-17T02:09:25.004Z` |
| 8 | Confirm missing coordinates remain `LOCATION_MISSING` | **PASS** | Baseline before capture: `Verified GPS: 0`, `LOCATION_MISSING: 92`. With 3 synthetic test locations plotted, remaining `89` households stayed strictly `LOCATION_MISSING` and excluded from clusters/routes |
| 9 | Confirm verified locations appear on map | **PASS** | SVG coordinate map (`OfflineHouseholdMapCanvas`) rendered `3` verified pins (`pinCount: 3`, `Verified GPS: 3`) |
| 10 | Test zoom, pan & household selection | **PASS** | Zoom In x2, pointer drag pan (`pointerdown`/`pointermove`/`pointerup`), Fit reset, and pin click selection rendered selected household card with `Open Household` action |
| 11 | Test geographic grouping | **PASS** | `Group Verified` at `1 km` radius formed 2 clusters (`Belwadi Tola Group 1` with 2 nearby points, `Belwadi Tola Group 2` with north hamlet point), excluding all `89` missing households |
| 12 | Test straight-line distance calculations | **PASS** | Displayed explicit straight-line Haversine distances (`Leg straight-line: 3.65 km`, `3.58 km`, total `7.234 km`, labeled *"not road distance"*) |
| 13 | Generate route & verify `P1 -> P2 -> P3 -> No due` order | **PASS** (partial cohort) | Route ordered farther `P1` (`HH-50DBO4` / `BE-116`) #1 ahead of closer `P2` (`HH-02GGF7` / `BE-183`) #2 and `No Due` (`HH-0XHW8S` / `BE-210`) #3, proving priority precedes proximity. *Note: ASHA-RRR5 had `3` P3 visits, all inside households that also had higher P1/P2 due items on 2026-12-17, so no standalone P3-max household existed on the live profile; all 4 `P1 -> P2 -> P3 -> None` tiers passed in `v2Phase4GeoPlanning.test.ts`.* |
| 14 | Manually reorder route stops | **PASS** | Clicking `Move stop 1 down` updated stop sequence to `[BE-183, BE-116, BE-210]`, bumped `route_plan.version` to `2`, and recalculated straight-line leg distances |
| 15 | Save, force-stop & reopen the app | **PASS** | Ran `am force-stop org.chandrapuri.swasthyasaathi` + cold relaunch (`TotalTime: 1835 ms`) in Airplane Mode |
| 16 | Confirm route persistence | **PASS** | Reopened `#/asha/map` rendered saved `RT-ASHA-RRR5-2026-12-17-mxqx8gzx` (`v2`, `ACTIVE`), all 3 reordered stops in exact saved order, `7.234 km` total, and `2` persisted `geo_group` clusters |
| 17 | Verify offline operation in Airplane Mode | **PASS** | All GPS capture, verification, map/clustering/routing, and restart steps ran with `airplane=1`, `wifi=0`, `mobile_data` disabled (`Network.connected=false`); restored cleanly to `airplane=0, wifi=0, mobile=1` |
| 18 | Check VIS, follow-ups, OCR & offline AI regressions | **PASS** (automated + boot) / **NOT TESTED** (interactive Q&A/voice in this run) | All plugins (`OfflineVoice`, `SwasthyaAi`, `OfflineOcr`, `Geolocation`, `Camera`, `CapacitorSQLite`) registered cleanly in logcat on cold launch with zero crashes; `143` VIS records and `3` OCR documents remained intact; `npx vitest run` (`11` files / `41` tests PASS) and `python -m pytest tests -q` (`324` passed, `0` failed) passed after the 45s GPS fix |

---

## 2. Bugs Found, Fixed & Release Privacy Note
1. **Indoor Cold-Start GNSS Timeout Bug Fixed (`offlineLocationService.ts`):**
   - **Found:** On Moto G64 5G indoors under Airplane Mode (without A-GPS cell/Wi-Fi aid), Android's cold GNSS fix took `~21` seconds (`accuracy: 100 m`), causing our initial `timeout: 20_000, maximumAge: 0` call to fail with `Could not obtain location in time (OS-PLUG-GLOC-0010)`.
   - **Fixed:** Updated [offlineLocationService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/location/offlineLocationService.ts) to `timeout: 45_000, maximumAge: 30_000` with a balanced `15_000 ms` fallback, rebuilt APK, reinstalled with `-r`, and verified real offline `Capture Offline GPS` succeeded inside the UI.
2. **Release Build Logging Note:**
   - App TypeScript/Android code never logs `latitude`/`longitude`. In this **debug** build, `@capacitor-community/sqlite`'s verbose debug bridge (`Capacitor/Console` / `Capacitor/Plugin`) prints bound SQL values to `logcat`; ensure production release builds disable SQLite plugin verbose logging and set `android:debuggable="false"`.
