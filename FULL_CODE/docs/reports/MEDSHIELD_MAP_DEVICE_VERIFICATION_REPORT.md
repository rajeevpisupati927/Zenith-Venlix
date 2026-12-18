# MedShield — OnePlus Nord 3 Device Verification Report

**Date:** 2026-12-18  
**Device:** OnePlus Nord 3 5G (`CPH2491`, `1240x2772`), ADB serial `55GQWWTCMZNN4PGY`

---

## 1. Installation & Launch Verification
- **Install Command:** `adb -s 55GQWWTCMZNN4PGY install -r "C:\Users\VIDWAN\Documents\Zenith-venlix-apk-map-ux-20261218\app-debug-map-ux.apk"` -> `Performing Streamed Install` / `Success` (`exit 0`).
- **App Data Preserved:** Existing ASHA session (`Welcome, Sunaina`) and local SQLite data (`Verified: 3 • Unverified: 0 • Missing: 103`) remained intact (no `uninstall` or `pm clear`).
- **Installed Timestamp:** `lastUpdateTime=2026-12-18 22:57:12` (`versionCode=1`, `versionName=1.0`).
- **Launch & Logcat:** Launched `org.chandrapuri.swasthyasaathi` (`APP_PID=8730`); `0` `FATAL EXCEPTION` or `AndroidRuntime` crashes.

## 2. Device Screenshot & Interaction Evidence
Captured screenshots in `C:\Users\VIDWAN\.gemini\antigravity\brain\0dcc5a67-f9d1-4467-ba38-0761a8e68cdd\scratch\`:
- `oneplus_map_new.png`: Verified compact 2-column filter bar, single-line `"Offline WGS84 • Pinch & Drag • 1.0x (3)"` pill, cluster `2`, marker `AM-187` (`3`), and `~111 m straight-line` scale bar.
- `oneplus_map_scrolled.png`: Verified `input swipe` inside the map viewport pans the map cleanly without scrolling the outer page (`touch-action: none` + `overscroll-behavior: contain`).
- `oneplus_map_controls.png`: Verified `Fit`, `Reset`, and `GPS` buttons + compact 2-row legend (`P1 Urgent`, `P2 Routine`, `P3 Follow-up`, `No Due Items`, `Cluster`) + `Households Without Verified Coordinates (103)`.
- `oneplus_map_cluster.png`: Verified tapping cluster `2` expanded it and zoomed smoothly from `1.0x` to `2.3x` (`~49 m straight-line`).
- `oneplus_map_selected.png`: Verified tapping `AM-187` highlighted the pin with the blue selection halo and opened the compact panel (`House AM-187 · Imran Ansari`, `HH-0CXDQG • Amrapur • GPS ±18.6 m`, `No Due Items`, `Due Visits: 0`, `×`).

## 3. Verification Classification
- **Installed and launched:** Verified (`APP_PID=8730`, `0` crashes).
- **Visually inspected:** Verified via 5 real device screenshots on `55GQWWTCMZNN4PGY`.
- **ADB-injected touch tested:** Verified one-finger map panning (`swipe` inside viewport), cluster tap expansion (`1.0x -> 2.3x`), marker tap selection (`AM-187`), and `Reset` tap.
- **Physical two-finger pinch & offline airplane-mode GPS toggle:** Multi-touch hardware pinch and outdoor GNSS fix require manual human finger/radio testing on the physical phone (ADB `input` only injects single-pointer events).
- **Git:** Zero commits, zero pushes, all unrelated uncommitted changes preserved.
