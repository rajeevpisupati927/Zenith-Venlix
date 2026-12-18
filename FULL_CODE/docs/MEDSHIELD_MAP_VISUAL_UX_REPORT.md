# MedShield — OnePlus Nord 3 Map Visual UX Report

**Date:** 2026-12-18  
**Connected Device:** OnePlus Nord 3 5G (`CPH2491`, ADB serial `55GQWWTCMZNN4PGY`)

---

## 1. Installed APK vs. Local Source Status
- **Installed Package (`org.chandrapuri.swasthyasaathi`):** `lastUpdateTime=2026-12-18 17:17:10` (synced from `android/app/src/main/assets/public/index.html` built at `17:15:15`).
- **Latest Frontend Build (`FULL_CODE/frontend/dist/index.html`):** Built after `22:42:53`.
- **Conclusion:** The APK currently installed on the OnePlus Nord 3 does **not** yet contain the latest map visual & touch UX changes. Per the protection rule (*do not rebuild or overwrite the protected APK without explicit approval*), the APK (`0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`) was left untouched. Live on-device screenshot verification of the new map UI requires your explicit approval to run `npm run cap:sync` and rebuild/install the APK.

---

## 2. Visual UX Refinements Implemented
1. **Crisp Marker Labels (`OfflineHouseholdMapCanvas.tsx`):** Added `paintOrder="stroke"` with a `3px` white halo around house numbers so labels remain legible over coordinate gridlines, route lines, and nearby pins.
2. **Clear Labeled Controls (`OfflineHouseholdMapCanvas.tsx`, `global.css`):** Replaced icon-only floating buttons with compact horizontal labeled pills (`Fit`, `Reset`, `GPS`) in the bottom-right corner (`height: 38px`, `min-width: 40px`) so an ASHA worker immediately understands each control without obscuring the bottom-left scale bar or central map area.
3. **Reduced Chrome & Compact Legend (`global.css`):** Tightened `.ss-geo-legend` spacing (`padding: 6px 10px`, `font-size: 11.5px`) and removed redundant borders/heavy shadows while preserving P1/P2/P3 clinical priority colors.

---

## 3. Verification Results
- `npx tsc --noEmit`: `exit 0` (`0` errors)
- `npx vitest run`: `20` files, `78 passed` (`5.54s`), including `offlineMap.test.ts` (`4 passed`)
- `npm run build`: `exit 0`
- **Protected APK SHA-256:** Unchanged (`0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`)
- **Physical OnePlus Nord 3 Visual Verification:** Pending explicit approval to rebuild and install the APK onto `55GQWWTCMZNN4PGY`.
