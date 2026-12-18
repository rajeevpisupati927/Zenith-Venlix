# MedShield — ASHA's Own SIM Emergency Calling Architecture & Verification Report

**Date:** `2026-12-18` (`+05:30`)  
**Emergency Destination:** `6304088189` (`Chandrapuri District Hospital (UNVERIFIED SAMPLE CONTACT)`)  
**Target Device:** Motorola Moto G64 5G (`ZA222MJZQZ`, Android `15` / API `35`, `org.chandrapuri.swasthyasaathi`)

---

## 1. Architecture: Before vs After

- **Before:** External Bluetooth LE GSM gateway (`offlineGsmGatewayService.ts` / `GsmGatewayPlugin.java`) or cloud/backend telephony (`voice_call_service.py`) was placed in the primary **Call Hospital** path.
- **After (Implemented):** **Zero external GSM gateway, zero Bluetooth, zero Wi-Fi, zero internet, zero Twilio/cloud dependency.** The ASHA worker's own Android phone and SIM card place the call directly:

```text
MedShield Emergency Panel (ChatMessage.tsx / AlertCard.tsx)
  │  1. Resolve ASHA -> Village (villageEmergencyMessages.ts; zero AI, 100% offline)
  │  2. Select exact static village emergency message (6 villages)
  │  3. Display destination 6304088189 (UNVERIFIED SAMPLE CONTACT)
  ▼
emergencyCallService.ts -> EmergencyCallPlugin.java
  │  4. Check Airplane Mode, SIM_STATE_READY, dual-SIM / default voice sub, CALL_PHONE
  │  5. Explicit tap -> Intent(Intent.ACTION_CALL, tel:6304088189) via ASHA's SIM
  │     (or safe Intent.ACTION_DIAL fallback if CALL_PHONE denied)
  ▼
Android 15 Telecom / Cellular Network -> CALL CONNECTED — MANUAL MESSAGE REQUIRED
  (ASHA reads the prominently displayed village message aloud; [ Open SMS ] preserved)
```

---

## 2. Authoritative ASHA-to-Village Mapping & Six Predefined Messages

Derived directly from `data/ashas.csv` and `data/households.csv` in [villageEmergencyMessages.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/villageEmergencyMessages.ts):

| ASHA ID | Name | Assigned Village(s) | Behavior |
|---|---|---|---|
| `ASHA-096P` | Sunaina Devi | `Amrapur` | Deterministic single village |
| `ASHA-RRR5` | Kalavati Kumari | `Belwadi Tola` | Deterministic single village |
| `ASHA-YFK5` | Rinku Devi | `Kesarganj` | Deterministic single village |
| `ASHA-L9R8` | Shabnam Khatoon | `Dhanpura` | Deterministic single village |
| `ASHA-KQXR` | Malti Devi | `Navagaon Khurd`, `Sitapahari` | Uses emergency household village if known; otherwise requires explicit user confirmation (persisted locally; never guesses) |

**Six Static Offline Messages:**
1. `Amrapur`: `"It's an emergency in Amrapur village. Immediate assistance is required."`
2. `Belwadi Tola`: `"It's an emergency in Belwadi Tola village. Immediate assistance is required."`
3. `Kesarganj`: `"It's an emergency in Kesarganj village. Immediate assistance is required."`
4. `Dhanpura`: `"It's an emergency in Dhanpura village. Immediate assistance is required."`
5. `Navagaon Khurd`: `"It's an emergency in Navagaon Khurd village. Immediate assistance is required."`
6. `Sitapahari`: `"It's an emergency in Sitapahari village. Immediate assistance is required."`

---

## 3. Android 15 Audio Uplink Investigation & Honest Limitation

- **Observed ADB Evidence (`adb shell dumpsys audio` & `dumpsys telecom`):**
  - `com.android.server.telecom` (`uid 1000`) acquires `AudioFocus_For_Phone_Ring_And_Calls` (`AA=USAGE_VOICE_COMMUNICATION/CONTENT_TYPE_SPEECH`) during cellular calls, and `TelephonyConnectionService` (`com.android.phone`) owns `AUDIO_STREAM_VOICE_CALL`.
  - Third-party apps on unrooted Android 15 do not hold privileged `MODIFY_PHONE_STATE` / `CALL_AUDIO` permissions.
- **Conclusion:** **Remote automated TTS/MP3 injection into a live cellular call uplink is blocked by Android 15.** MedShield therefore **does not** fake remote playback or auto-hang-up; instead, it initiates the real SIM call, displays **`CALL CONNECTED — MANUAL MESSAGE REQUIRED`** with the exact village message highlighted for the ASHA to read aloud, and offers an optional **Play Local Speaker Only** button + **`[ Open SMS ]`** fallback.

---

## 4. Offline Behavior & 2G Limitations

- **Zero Internet Required:** Village resolution, static message lookup, SMS drafting, and `ACTION_CALL` / `ACTION_DIAL` require **zero** Wi-Fi, mobile data, or backend connectivity.
- **Cellular Voice Dependency:** Placing a SIM call still requires cellular voice registration (`mVoiceRegState=0(IN_SERVICE)`) and Airplane Mode OFF; patchy 2G coverage may support voice calls where data fails, but cannot guarantee call completion in zero-signal dead zones.

---

## 5. Moto G64 (`ZA222MJZQZ`) ADB Verification & Build Results

- **Device:** `moto g64 5G`, Android `15` (API `35`), `org.chandrapuri.swasthyasaathi`
- **Telephony & Telecom (`dumpsys telecom` / `telephony.registry`):**
  - `defaultVoiceSubId: 1`, `outgoingPhoneAccountForTelScheme`: `TelephonyConnectionService`
  - `mVoiceRegState=0(IN_SERVICE)`, `availableServices=[VOICE,SMS,VIDEO]`, `CALL_PHONE: granted=true`
- **Offline App Launch Check:** With `WIFI=0`, `AIRPLANE=0`, `svc data disable`, `mVoiceRegState=0(IN_SERVICE)`:
  - `am start -W -n org.chandrapuri.swasthyasaathi/.MainActivity` → `Status: ok`, `LaunchState: COLD`, `TotalTime: 1817 ms`
- **APK Build & Install:**
  - `.\gradlew.bat :app:assembleDebug` → **BUILD SUCCESSFUL in 47s**
  - **Size:** `1,206,870,844` bytes (`1,150.96 MiB`)
  - **SHA-256:** `171FC6F4D565837185F5E62D48ACD682B2FC428637986EB98A38FF1F4F20E194`
  - `adb install -r` → **Success**
  - **SQLite Preservation:** `swasthya_saathiSQLite.db` (`6,574,080` bytes) preserved intact.

---

## 6. Automated Test Results

- **Python (`pytest tests/test_phase6_api_and_submission.py tests/test_emergency_voice_call.py -q`):** **25 passed in 4.94s**
- **Frontend (`npx tsc --noEmit` + `npx vitest run`):** **0 TypeScript errors; 16 / 16 test files passed, 63 / 63 tests passed** (including [villageEmergencySimCall.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/__tests__/villageEmergencySimCall.test.ts))
- **Live Calls Placed During Tests:** **0**

---

## 7. What Is Verified vs Unverified

- **Verified:** All 6 static messages, all 5 ASHA-to-village mappings (including multi-village `ASHA-KQXR` confirmation), `6304088189` (`UNVERIFIED SAMPLE CONTACT`), `CALL_PHONE` / `ACTION_DIAL` / dual-SIM / debounce logic, zero network calls, APK install & cold launch with `WIFI=0` / `AIRPLANE=0` / `IN_SERVICE`, and SQLite data preservation.
- **Not Yet Physically Verified:** Placing an actual live cellular call to a developer-controlled test number (`6304088189` was not dialed during automated verification per safety rules).
- **Git:** No commits or pushes performed.
