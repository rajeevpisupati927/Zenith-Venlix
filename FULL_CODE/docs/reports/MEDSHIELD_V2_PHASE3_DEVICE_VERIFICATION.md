# MEDSHIELD V2 PHASE 3 — PHYSICAL ANDROID DEVICE VERIFICATION REPORT

**Date:** 2026-12-17  
**Target Device:** Motorola Moto G64 5G (`moto g64 5G`, ADB serial `ZA222MJZQZ`)  
**Branch (Uncommitted / No Push):** `feat/android-native-ai-and-sqlite-repair`  

---

## Verdict: **Phase 3 partially verified**
On-device offline OCR execution, OS Photos gallery picker (`Select Image`), multilingual candidate extraction (after fixing a genuine Telugu ZWNJ/space bug), Airplane Mode isolation, human verification UI gate, SQLite v6 persistence, non-mutation of member clinical registers, and force-stop survival are **PASS** on Moto G64 5G hardware. Physical rear camera shutter capture (`@capacitor/camera` -> `com.motorola.camera3`) remains **NOT TESTED** because `android.permission.CAMERA` is still `granted=false` awaiting a manual **Capture Photo** tap. Synthetic printed test cards (`card_en.png`, `card_hi.png`, `card_te.png`) are staged in `/sdcard/Pictures/MedShieldTest/` on the device.

---

## 1. Exact Device and Android Details
| Property | Measured Value |
|---|---|
| Device Model | `moto g64 5G` (`cancunf_g_syspq`) |
| ADB Status | `device` (authorized) |
| Android OS / API Level | Android `15` / API `35` |
| CPU Architecture ABI | `arm64-v8a` |
| Physical RAM (`MemTotal` / `MemAvailable`) | `11,903,228 kB` (`11.35 GiB`) total / `6,978,864 kB` (`6.66 GiB`) available |
| Internal Storage (`/data` / `/storage/emulated/0`) | `231G` total / `121G` used / **`110G` available** (`53%` used) |

---

## 2. APK Identity and Size
| Item | Measured Value |
|---|---|
| APK Path | `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk` |
| Package ID / Label | `org.chandrapuri.swasthyasaathi` (`MedShield`) |
| Version Code / Name | `versionCode=1` / `versionName=1.0` (`minSdk=26`, `targetSdk=37`) |
| Native ABI | `arm64-v8a` |
| Final Rebuilt APK Size (after Telugu extractor fix) | **`1,187,608,193` bytes (`1.1060 GiB`)** |
| Bundled English OCR Inside APK | `assets/mlkit-google-ocr-models/.../Latn_ctc/...`, `lib/arm64-v8a/libmlkit_google_ocr_pipeline.so` (`com.google.mlkit:text-recognition:16.0.1`) |
| Bundled Hindi OCR Inside APK | `assets/mlkit-google-ocr-models/.../Deva_ctc/...` (`com.google.mlkit:text-recognition-devanagari:16.0.1`) |
| Bundled Telugu OCR Inside APK | `assets/tessdata/tel.traineddata` (`2,769,654` B), `lib/arm64-v8a/libtesseract.so`, `lib/arm64-v8a/libleptonica.so` (`tesseract4android:4.9.0`) |

---

## 3. Installation & App Preservation Result — **PASS**
- Verified pre-existing package `org.chandrapuri.swasthyasaathi` (`versionCode=1`, `versionName=1.0`) prior to installation; used `adb -s ZA222MJZQZ install -r` **without uninstalling or clearing app data**.
- Initial install & post-bugfix reinstall both completed with `Performing Streamed Install -> Success`.
- Cold launch time: `1752 ms` (baseline) / `1654 ms` (Airplane Mode) / `1730 ms` (post-verification force-stop restart); zero `AndroidRuntime:E` crashes.
- Pre-existing offline session (`ASHA-RRR5` — `Kalavati Kumari`, `source: "offline_sqlite"`), `143` VIS records, assigned households (`HH-014Q8O`, `HH-02GGF7`, `HH-08MLZ4`, etc.), and pre-existing `sync_queue` (`2` `alert_status_update` + `1` `visit_completion` pending) were all preserved cleanly across SQLite v6 upgrade.

---

## 4. Physical OCR Results (Synthetic Printed Documents)
Synthetic HarfBuzz/DirectWrite printed test cards (`1080x820` PNG) were tested in **Airplane Mode** via `OfflineOcrPlugin` (`savePrivateDocumentImage` + `recognizeDocument`).

### English (`mlkit-latin`) — **PASS**
- **Offline Execution:** Yes (`Selected local version of com.google.mlkit.dynamite.text.latin`, zero network calls).
- **Mean Confidence:** `0.828` (`82.8%`).
- **Extracted Text (verbatim):**
  `MEDSHIELD SYNTHETIC ANC LAB\nCARD\nPatient Name: Lakshmi Devi\nDate: 26/10/2026\nANC Visit: 3\nBP: 148/94 mmHg\nHb: 8.6 g/dL\nWeight: 56 kg`
- **Errors Observed:** None (100% character accuracy across all lines and numbers). Also verified `rotationDegrees=90` recognized `132` chars cleanly without modifying original saved SHA-256.
- **Latency:** Cold `274 ms` (`291.8 ms` wall) / Warm `131 ms` (`159.0 ms` wall).

### Hindi (`mlkit-devanagari`) — **PASS (with real-world OCR error needing human review)**
- **Offline Execution:** Yes (`Selected local version of com.google.mlkit.dynamite.text.devanagari`, zero network calls).
- **Mean Confidence:** `0.815` (`81.5%`).
- **Extracted Text (verbatim):**
  `प्रसवपूर्व जांच कार्ड (SYNTHETIC TEST)\nरोगी का नामः सुनीता देवी\nदिनांक: 26/10/2026\nरक्तचाप: १३०/८० mmHg\nहीमोग्लोबिन: ९.५७/dL\nशुगर: १६५ mg/dL\nवजन: ५४.५ kg`
- **Character / Field Recognition Errors Observed:**
  1. `नाम:` misread colon as visarga `नामः`.
  2. `९.५ g/dL` merged `५` + `g` into **`९.५७/dL`** (`9.57` instead of `9.5`) — demonstrating why MedShield's `UNVERIFIED` start + manual edit workflow is clinically essential.
  3. BP (`१३०/८०`), Sugar (`१६५`), Date (`26/10/2026`), Weight (`५४.५`) normalized accurately.
- **Latency:** Cold `133 ms` (`161.3 ms` wall) / Warm `137 ms` (`156.0 ms` wall).

### Telugu (`tesseract-tel`) — **PASS (after extractor fix)**
- **Offline Execution:** Yes (`tesseract4android-4.9.0-tel-tessdata_fast` using bundled `assets/tessdata/tel.traineddata`).
- **Mean Confidence:** `0.79` (`79.0%`).
- **Extracted Text (verbatim):**
  `గరధారణ పరీక్ష కార్డు (5711764౯16\n7౯57౧)\n\nరోగి పేరు: పద్మ కుమారి\nలేద్‌: 26/10/2026\n\nబీపీ: 140/90 ౧౧౫౫౮\nహెచ్‌ బి: 10.2 8/61\nషుగర్‌: 180 ౧౧/61\nబరువు: 52 [౮`
- **Character / Field Recognition Errors Observed:**
  1. Embedded ASCII letters on mixed-script cards (`SYNTHETIC TEST`, `mmHg`, `g/dL`, `mg/dL`, `kg`) render as Telugu-lookalike glyphs (`5711764౯16`, `౧౧౫౫౮`, `8/61`, `౧౧/61`, `[౮`) in pure `tel` Tesseract mode because `eng.traineddata` is not bundled inside Tesseract.
  2. `గర్భధారణ` lost subscribed `భ` (`గరధారణ`), and `తేదీ:` was read as `లేద్‌:`.
  3. All Telugu field labels (`రోగి పేరు`, `బీపీ`, `హెచ్‌ బి`, `షుగర్‌`, `బరువు`) and all numeric values (`140/90`, `10.2`, `180`, `52`, `26/10/2026`) read accurately.
- **Latency:** Cold `275 ms` (`295.8 ms` wall) / Warm `258 ms` (`288.9 ms` wall).

---

## 5. Stage 4 — Human Verification, Base Register Protection & Persistence — **PASS**
Executed inside live UI (`DocumentScanModal` on Household `HH-014Q8O`, member `M-5LP6DSXF` `Rajesh Manjhi`) using synthetic Telugu document `DOC-HW-TE-VERIFY`:
1. **Candidate Fields Start Unverified — PASS:** After clicking **Run Offline OCR**, UI displayed all **6** extracted fields (`Patient / Member Name`, `Document / Checkup Date`, `Blood Pressure (BP)`, `Haemoglobin (Hb)`, `Blood Sugar (RBS)`, `Weight`), each labeled **`UNVERIFIED`**.
2. **Pre-Verification Gate — PASS:** `SELECT COUNT(*) FROM verified_observation WHERE document_id = 'DOC-HW-TE-VERIFY'` returned **`0`** prior to saving human decisions.
3. **Human Edit + Confirm — PASS:** Edited BP `140/90` -> `142/92` (`CORRECTED`), confirmed Hb `10.2` (`CONFIRMED`), clicked **Save Verified Observations** -> UI banner confirmed `Saved 2 verified observation(s) to local SQLite and sync queue. Base register rows remain protected.`
4. **Base Register Non-Mutation — PASS:** `member` row `M-5LP6DSXF` retained `last_anc_bp: null, last_hb_gdl: null, last_rbs_mg_dl: null` before and after verification.
5. **Audit & Force-Stop Survival — PASS:** `am force-stop org.chandrapuri.swasthyasaathi` followed by cold relaunch in Airplane Mode preserved `DOC-HW-TE-VERIFY` (`partially_verified`), `2` `verified_observation` rows (`sync_status: 'pending_sync'`), `4` `document_audit_log` rows (`CAPTURED`, `OCR_RUN`, `CORRECTED`, `CONFIRMED`), and `2` `sync_queue` (`document_verification_audit`, `pending`) entries visible in UI (`5 Pending` in status chip -> cleaned synthetic rows afterward to keep existing `3 Pending` state intact).

---

## 6. Stage 5 — Airplane Mode Verification — **PASS**
- **Original Connectivity Recorded:** `airplane=0`, `wifi=0`, `mobile_data=1`.
- **Airplane Mode Enforced During Testing:** `airplane=1`, `wifi=0`, `mobile_data=1` (with `svc wifi disable` & `svc data disable`; Capacitor `Network.getStatus()` reported **`{ connected: false, connectionType: "none" }`**).
- **Results Under Airplane Mode:** Cold app launch (`1654 ms`), offline session & `143` visits access, EN/HI/TE OCR runs, UI candidate correction/verification, and `am force-stop` relaunch (`1730 ms`) all completed offline.
- **Network/Download Log Audit:** Logcat showed `DynamiteModule: Selected local version of com.google.mlkit.dynamite.text.latin` and `.devanagari`, and local `tesseract-tel` loading, with **zero model downloads** and **zero failed network exceptions** from OCR.
- **Connectivity Restored:** `airplane=0`, `wifi=0`, `mobile_data=1`.

---

## 7. Stage 6 — Real Device RAM, CPU & Latency Measurements (`dumpsys meminfo`, `/proc/<pid>/stat`)
*Note: Baseline process RSS/PSS includes loaded V1 native modules (Qwen/E5 + Telugu Vosk preloaded at boot + WebView + SQLite).*

| Phase / Script | Cold Native (`ms`) | Warm Native (`ms`) | Total PSS (`kB` / `MiB`) | Native Heap (`kB`) | CPU Ticks (Cold) |
|---|---|---|---|---|---|
| Idle App Before OCR | — | — | `1,548,516` (`1512.2 MiB`) | `896,618` | — |
| English (`mlkit-latin`) | `274` (`291.8` wall) | `131` (`159.0` wall) | `1,552,758` cold / `1,551,154` warm | `916,838` | `75` |
| Hindi (`mlkit-devanagari`) | `133` (`161.3` wall) | `137` (`156.0` wall) | `1,554,046` cold / `1,554,302` warm | `918,846` | `40` |
| Telugu (`tesseract-tel`) | `275` (`295.8` wall) | `258` (`288.9` wall) | `1,541,438` cold / `1,540,402` warm | `900,486` | `44` |
| Post-OCR Settled | — | — | `1,540,322` (`1504.2 MiB`) | `900,498` | — |

- Peak native OCR overhead over idle baseline: `+22,228 kB` (`+21.7 MiB`) Native Heap across ML Kit Latin+Devanagari; Tesseract freed its temporary page buffer after completion (`Native Heap` returned to `900,498 kB`). Zero crashes or ANRs.

---

## 8. Stage 7 — Regression & Component Verification Matrix
| Check / Workflow | Status | Evidence |
|---|---|---|
| TypeScript (`npx tsc --noEmit`) | **PASS** | Exit code `0` after final Telugu extractor edit |
| Frontend Suite (`npx vitest run`) | **PASS** | `10 passed (10)` files / `38 passed (38)` tests (`visParity` `39/39` & `346/346`, `sqliteMigrations` A–H v1–v6, `v2Phase1`, `v2Phase2`, `v2Phase3DocumentOcr`, `stretchSyncAndVoice`, etc.) |
| Python Suite (`python -m pytest tests -q`) | **PASS** | `323 passed in 64.07s` (`0` failures) including `test_v2_phase3_ocr_sync.py` |
| SQLite v6 Upgrade on Live Device | **PASS** | `sync_queue` upgraded cleanly to `sync_queue_v6`, `scanned_document` / `verified_observation` / `document_audit_log` created without losing `ASHA-RRR5` or `3` pre-existing pending sync items |
| Existing VIS / Follow-up / Timeline Persistence | **PASS** | Verified in Vitest (`38/38`) + `143` live ASHA visits accessible in Airplane Mode |
| Offline AI (`SwasthyaAi`) & Voice (`OfflineVoice`) Startup | **PASS** (boot check) / **NOT TESTED** (interactive Q&A/mic in this session) | Logcat confirmed `OfflineVoicePlugin: Preloaded Telugu Vosk model in 2413 ms` and `Registering plugin instance: SwasthyaAi` without errors |
| Live Physical Rear Camera Capture (`Capture Photo`) | **NOT TESTED** | `CAMERA` permission & `IONCAMRFileProvider` (`com.motorola.camera3`) verified in installed manifest (`granted=false` awaiting first user tap), requires manual shutter capture |
| OS Photos Gallery Picker (`Select Image`) | **PASS** | User physically picked an image via OS Photos picker on Moto G64 5G, saving `DOC-HH-014Q8O-0c1d64c0` (`Status: captured`) into local SQLite |

---

## 9. Bugs Discovered & Fixes Made During Hardware Verification
1. **Telugu Extraction Bug Found on Real Moto G64 5G Hardware (`ocrFieldExtractor.ts`):**
   - **Discovery:** First live Tesseract run on `card_te.png` returned `హెచ్‌ బి: 10.2` (with space + ZWNJ `\u200C`) and `షుగర్‌: 180` (with trailing ZWNJ `\u200C`), causing `extractCandidateFieldsFromOcr` to miss Haemoglobin (`Hb`) and Blood Sugar (`RBS`) (`4` extracted fields instead of `6`).
   - **Fix:** Updated [ocrFieldExtractor.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/ocrFieldExtractor.ts) to strip `\u200C`/`\u200D` during normalized regex matching (`norm`) and match `హెచ్\s*బి`, plus added a hardware-exact regression test in [v2Phase3DocumentOcr.test.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/storage/__tests__/v2Phase3DocumentOcr.test.ts). Rebuilt APK, reinstalled via `adb install -r`, and re-verified all **6/6** Telugu candidate fields extracting cleanly on Moto G64 5G.
2. **Known Mixed-Script Tesseract Telugu Constraint (Documented, Not Altered):**
   - In pure `te` mode, inline English units (`mmHg`, `g/dL`, `mg/dL`, `kg`) render as Telugu-shape lookalikes (`౧౧౫౫౮`, `8/61`, `౧౧/61`) because `tel.traineddata` does not contain Latin glyphs. Human review & editable candidate inputs mitigate this safely.

---

## 10. Manual Steps to Complete the Remaining Camera & Gallery Check (Optional)
If you want to verify physical camera & gallery tapping right now on the phone:
1. Enable **Airplane Mode** on the Moto G64 5G.
2. Open **MedShield** -> tap **Houses** -> open any assigned household (e.g. `HH-014Q8O`) -> scroll to **Scanned Documents & Verified Observations** -> tap **Scan Document**.
3. Tap **Capture Photo**, grant **Camera** permission when Android prompts, capture a photo of printed English/Hindi/Telugu text, choose **OCR Script Mode**, tap **Run Offline OCR**, verify candidate fields show **UNVERIFIED**, edit one value, confirm, and tap **Save Verified Observations**.
4. You can also test **Select Image** using the 3 staged test cards in your Gallery under `Pictures / MedShieldTest` (`card_en.png`, `card_hi.png`, `card_te.png`).
