# MEDSHIELD V2 — PHASE 3 IMPLEMENTATION REPORT
## Offline Multilingual Document Scanning & OCR (English + Hindi + Telugu)

**Date:** 2026-12-17  
**Branch:** `feat/android-native-ai-and-sqlite-repair`  
**Owners & Boundaries Preserved:**  
- **Rajeev (Frontend / Android / Camera / Native OCR UI):** Camera/image capture, private storage, `OfflineOcrPlugin.java`, `offlineOcrService.ts`, `DocumentScanModal.tsx`, `ScannedDocumentsCard`, and `HouseholdDetailsPage.tsx` integration.
- **Vidwan (Data / SQLite v6 / Sync):** SQLite Migration v6 (`scanned_document`, `verified_observation`, `document_audit_log`, `sync_queue` CHECK expansion `'document_verification_audit'`), atomic transactions in `offlineDataService.ts`, `syncEngine.ts`, FastAPI `ServerSyncStore` & `visit_routes.py`.
- **Akhil (Extraction Logic):** Pure deterministic `ocrFieldExtractor.ts` supporting Latin (`0-9`), Devanagari (`०-९`), and Telugu (`౦-౯`) numerals/terms without network calls, LLMs, silent translation, or modifications to `FULL_CODE/ai/*`, `ai_routes.py`, `rules_bundle.json`, or FAISS index.

---

## 1. Subphase 1 — Hybrid Offline OCR Engine Evaluation
ML Kit Text Recognition v2 supports bundled Latin and Devanagari offline models (`text-recognition:16.0.1` + `text-recognition-devanagari:16.0.1`), **not Telugu**. Verified hybrid selection:

| Script / Language | Bundled Offline Engine | Repository & License | Verified APK Artifacts |
|---|---|---|---|
| English (`en`) | `com.google.mlkit:text-recognition:16.0.1` | Google Maven (`dl.google.com`) — ML Kit Terms (on-device bundled `text-recognition-bundled-common:17.0.0`) | `Latn_ctc/...`, `libmlkit_google_ocr_pipeline.so` |
| Hindi (`hi`) | `com.google.mlkit:text-recognition-devanagari:16.0.1` | Google Maven (`dl.google.com`) — ML Kit Terms (on-device bundled `text-recognition-bundled-common:17.0.0`) | `Deva_ctc/...`, `libmlkit_google_ocr_pipeline.so` |
| Telugu (`te`) | `cz.adaptech.tesseract4android:tesseract4android:4.9.0` + `tel.traineddata` (`tessdata_fast`) | JitPack (`12,848,454` B AAR) + Apache 2.0 `tel.traineddata` (`2,769,654` B, sha256 `d10691fd...04ab`) | `assets/tessdata/tel.traineddata`, `lib/arm64-v8a/libtesseract.so`, `lib/arm64-v8a/libleptonica.so` |

- **Zero unbundled Google Play Services OCR models** or runtime downloads are used.
- `android/app/build.gradle` sets `androidResources.noCompress` including `'traineddata'`.

---

## 2. Files Inspected, Created & Modified

### Files Created
- [OfflineOcrPlugin.java](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ocr/OfflineOcrPlugin.java) — Capacitor native plugin (`getCapabilities`, `savePrivateDocumentImage`, `loadPrivateDocumentPreview`, `deletePrivateDocumentFile`, `recognizeDocument`) using private `filesDir/scanned_docs/`, image quality checks (luminance, sharpness, resolution), non-destructive temporary rotation (`rotationDegrees`), ML Kit Latin/Devanagari + Tesseract `tel` offline execution, `Bitmap.recycle()`, and zero PII logging.
- `FULL_CODE/frontend/android/app/src/main/assets/tessdata/tel.traineddata` — Local bundled Telugu OCR traineddata (`2,769,654` bytes / `2.64 MiB`).
- [offlineOcrService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/ocr/offlineOcrService.ts) — TypeScript bridge for `@capacitor/camera` (`saveToGallery: false`), native `OfflineOcr`, and non-native browser file selection fallback.
- [ocrFieldExtractor.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/ocrFieldExtractor.ts) — Deterministic multilingual extractor for BP, Hb, RBS, MUAC, weight, ANC visit count, checkup date (`YYYY-MM-DD`/`DD/MM/YYYY`), and verbatim patient name cues across EN/HI/TE scripts & digits.
- [DocumentScanModal.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/household/DocumentScanModal.tsx) — Interactive review workflow showing original image + SHA-256 + quality warnings, non-destructive rotation, script selector (`auto`/`en`/`hi`/`te`), editable candidate fields (`UNVERIFIED` start + low-confidence warning `< 72%` + Confirm/Correct/Reject controls), audit history viewer, and `ScannedDocumentsCard`.
- [v2Phase3DocumentOcr.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/v2Phase3DocumentOcr.test.ts) — Synthetic EN/HI/TE extraction tests, empty/corrupted handling, unauthorized ASHA check, human verification gate, base register non-mutation, safe delete, DB reopen persistence, and sync queue acknowledgement tests.
- [test_v2_phase3_ocr_sync.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/tests/test_v2_phase3_ocr_sync.py) — FastAPI `/v1/data/sync` + `/v1/data/households/{id}/verified-observations` integration test enforcing server-side verification status validation and ASHA authorization.

### Files Modified
- [package.json](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/package.json) & `package-lock.json` — Added `@capacitor/camera@9.0.1`.
- [build.gradle (root)](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/build.gradle), [app/build.gradle](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/build.gradle), [AndroidManifest.xml](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml), [file_paths.xml](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/res/xml/file_paths.xml), [MainActivity.java](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/MainActivity.java) — Added JitPack repo, OCR dependencies, `CAMERA` permission, `scanned_docs/` `FileProvider` path, and plugin registration.
- [domain.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/types/domain.ts) — Added `'document_verification_audit'` sync op type and Phase 3 document/observation/audit contracts.
- [schema.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/schema.ts) & [sqliteDriver.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/sqliteDriver.ts) — Bumped `CURRENT_SCHEMA_VERSION = 6`, added `scanned_document`, `verified_observation`, and `document_audit_log` tables, and expanded `sync_queue` CHECK constraint safely preserving existing rows.
- [offlineDataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/offlineDataService.ts), [syncEngine.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/syncEngine.ts), [dataAdapter.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataAdapter.ts), [dataService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/data/dataService.ts) — Atomic transactional document storage, forced `UNVERIFIED` persistence prior to human confirmation, explicit human verification queue/timeline/audit commits, safe deletion preserving verified observations + audit trail, and sync receipt propagation.
- [sync_store.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/sync_store.py) & [visit_routes.py](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/api/visit_routes.py) — Added `synced_verified_observations`, `document_verification_audit` idempotent handler (rejecting `UNVERIFIED` payloads), and `GET /v1/data/households/{household_id}/verified-observations`.
- [HouseholdDetailsPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/HouseholdDetailsPage.tsx) & [global.css](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/theme/global.css) — Integrated `ScannedDocumentsCard` and `DocumentScanModal` cleanly.
- [sqliteMigrations.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/sqliteMigrations.test.ts) — Updated fresh/upgrade checks for v6 and added Test H (v5 -> v6 upgrade preserving tasks & `sync_queue`).

---

## 3. Clinical Safety, Verification Gate & Privacy Enforcements
1. **Unverified Start:** `saveDocumentOcrResult` forces all persisted candidate fields to `verification_status: 'UNVERIFIED'`, regardless of OCR confidence.
2. **No Auto-Mutation of Base Register:** Verified observations write exclusively to `verified_observation` + `care_event` + `document_audit_log`; `member` clinical register columns (`last_anc_bp`, `last_hb_gdl`, etc.) are never modified automatically.
3. **No RAG/FAISS Indexing:** Captured images and raw OCR text are never inserted into `FULL_CODE/index/` or global AI RAG context.
4. **Private Storage & Safe Deletion:** Documents save under app-private `filesDir/scanned_docs/` (`saveToGallery: false`); safe delete deletes the image file and marks `processing_status = 'deleted'` while retaining historical `verified_observation` and `document_audit_log` rows.
5. **Server Gate:** `ServerSyncStore._apply_document_verification_audit` rejects any sync payload whose `verification_status` is not `'CONFIRMED'` or `'CORRECTED'`.

---

## 4. Verification Results & Measured Build Footprint
- **`npx tsc --noEmit`:** **PASS** (exit `0`).
- **`npx vitest run`:** **10 passed (10)** test files, **38 passed (38)** tests (`0` failures), including SQLite v6 fresh + v5->v6 migrations, EN/HI/TE extraction, verification gate, persistence across DB reopen, safe deletion, and sync acknowledgement.
- **`npm run build && npx cap sync android`:** **PASS** (`6` Capacitor Android plugins synced including `@capacitor/camera@9.0.1`).
- **`python -m pytest tests -q`:** **323 passed in 109.14s** (`0` failures).
- **Gradle Debug Build (`.\gradlew.bat :app:assembleDebug --no-daemon` with `-Djava.net.preferIPv4Stack=true`):** **PASS** (`BUILD SUCCESSFUL in 1m 57s`).
- **APK Size & Delta:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk` = **`1,187,607,726` bytes (`1.1060 GiB`)**, up **`+28,236,662` bytes (`+26.93 MiB`)** over Phase 2 (`1,159,371,064` bytes).
- **Untouched Protected Paths:** `git status --short FULL_CODE/ai FULL_CODE/data FULL_CODE/submission` returned empty (`0` changes).

---

## 5. Offline vs. Physical Hardware Verification Status & Remaining Blockers
- **Automated Verification (Completed):** TypeScript typecheck, Vitest (`38/38`), SQLite v6 migrations, VIS 39/39 & 346/346 parity, FastAPI `ServerSyncStore` OCR sync enforcement, and full Python suite (`323/323`).
- **Physical Android Verification (Pending Device Attachment):** `adb devices -l` returned empty (`0` connected devices). Therefore, **actual camera capture hardware frames, Android runtime `CAMERA` permission dialog, live ML Kit + Tesseract native RAM consumption, cold init time, and per-script CPU OCR latency on physical Android hardware remain UNMEASURED** and must not be fabricated or extrapolated from desktop runs.
- **Next Steps Before Phase 4:** Install the rebuilt `app-debug.apk` on a physical Android phone in Airplane Mode, run real EN/HI/TE document captures to record hardware RAM/latency metrics, confirm Telugu conjunct/vowel accuracy on camera captures, and await user review before starting Phase 4 (Geographic Household Visit Planning).
