# MedShield — Physical Android Map Touch UX Report

**Date:** 2026-12-18  
**Target Device Profile:** Moto G64 5G (Android 15)  
**Scope:** `FULL_CODE/frontend/src/components/household/OfflineHouseholdMapCanvas.tsx`, `FULL_CODE/frontend/src/theme/global.css`, `FULL_CODE/frontend/src/components/household/__tests__/offlineMap.test.ts`

---

## 1. Gesture & Rendering Improvements Implemented
1. **Midpoint-Anchored Pinch-to-Zoom (`computeMidpointPinchTransform`):**
   - Scales zoom smoothly between `0.6x` and `10x` while keeping the exact SVG coordinate under the two-finger midpoint anchored (preventing map jumping when a second finger touches down or during off-center pinching).
2. **Responsive One-Finger Panning & SVG Scale Mapping (`clientToSvgCoords`):**
   - Converts CSS pointer deltas to SVG `viewBox` (`680x420`) coordinates using `getBoundingClientRect()` so finger drag distance matches map movement 1:1 on narrow phone screens.
3. **`requestAnimationFrame` Throttling & Pointer Capture:**
   - Batches high-frequency pointer moves via `requestAnimationFrame` (`scheduleTransform`) with proper `cancelAnimationFrame` cleanup on unmount.
   - Uses `setPointerCapture` / `releasePointerCapture` on the `<svg>` element and handles `onPointerCancel` and 2-to-1 finger transitions without stuck drag state.
4. **Tap-vs-Drag Suppression (`TAP_MOVE_THRESHOLD_PX = 8`):**
   - Tracks `dragMovedRef` so dragging that starts on a marker or cluster pans the map without accidentally selecting the marker on finger release.
5. **Gesture-First Controls & Larger Viewport:**
   - Removed dedicated `+` and `−` zoom buttons (preserving wheel zoom and pinch-to-zoom) while keeping **Fit all markers**, **Reset map view**, and **Center on current location**.
   - Increased mobile viewport height (`clamp(340px, 58dvh, 540px)`) with `touch-action: none` and `overscroll-behavior: contain`, and enlarged marker pins (`r=11`/`13.5`) with `24px` SVG tap targets.

## 2. Automated Verification Results
- `npx tsc --noEmit`: `exit 0` (`0` errors)
- `npx vitest run`: `20` files, `78 passed` (`5.36s`), including `offlineMap.test.ts` (`4 passed`, verifying midpoint pinch math, zoom limits, gesture-first controls, clustering, and empty/missing coordinates)
- `npm run build`: `exit 0`
- **Protected APK SHA-256:** Unchanged (`0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`)
