# MedShield — Map Device Test Report

**Date:** 2026-12-18  
**Target Device:** Moto G64 5G (Android 15)

---

## 1. ADB Device Inspection (`adb devices -l`)
Observed attached device at test time:
`55GQWWTCMZNN4PGY device product:CPH2491 model:CPH2491 device:OP556FL1 transport_id:4` (OnePlus Nord 3 5G, **not** Moto G64 5G).

Additionally, per the strict APK protection rule, the protected APK (`FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`, SHA-256 `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`) was **not** rebuilt, overwritten, or reinstalled.

---

## 2. Physical Device Test Matrix
| Check | Status | Notes |
| :--- | :---: | :--- |
| 1. Two-finger pinch zoom (physical Moto G64) | **UNVERIFIED** | Moto G64 not connected & APK not rebuilt; midpoint math verified in `offlineMap.test.ts` |
| 2. Repeated zoom in/out | **UNVERIFIED** | Same as above |
| 3. One-finger panning | **UNVERIFIED** | Same as above |
| 4. Marker selection & drag suppression | **UNVERIFIED** | `TAP_MOVE_THRESHOLD_PX = 8` implemented in code; physical touch unverified |
| 5. Cluster interaction | **UNVERIFIED** | Clustering & expansion verified in `offlineMap.test.ts` |
| 6. Two-finger to one-finger transition | **UNVERIFIED** | Handled in `handlePointerEnd`; physical touch unverified |
| 7. Touch cancellation (`onPointerCancel`) | **UNVERIFIED** | Implemented with `releasePointerCapture`; physical touch unverified |
| 8. Fast repeated gestures / rAF | **UNVERIFIED** | `requestAnimationFrame` throttling implemented; physical touch unverified |
| 9. Map state after Household Details | **UNVERIFIED** | `sessionStorage` persistence implemented; physical device unverified |
| 10. Continuous movement CPU/memory | **UNVERIFIED** | Physical Moto G64 profiling unverified |

To test these updated frontend touch gestures on your physical Moto G64 5G, connect the Moto G64 and explicitly authorize `npm run cap:sync` + Gradle debug APK build/install.
