# MedShield — One-Tap Automated Emergency Voice Call Report

**Date:** `2026-12-18` (`+05:30`)  
**Target Device:** Motorola Moto G64 5G (`ZA222MJZQZ`, Android `15`, `arm64-v8a`)  
**Installed Package:** `org.chandrapuri.swasthyasaathi` (`adb install -r`, existing SQLite data preserved)

---

## 1. Architecture Implemented

Because Android OS prohibits third-party apps from injecting TTS audio into a live cellular voice call uplink (`ACTION_CALL`), MedShield implements a **provider-independent outbound voice-call gateway**:

```text
MedShield UI (Call Hospital tap, user_initiated=true)
  → automatedVoiceCallService.ts (idempotent request_id + active-call guard)
  → FastAPI POST /v1/emergency-call/initiate (FULL_CODE/api/voice_call_routes.py)
  → EmergencyVoiceCallManager (FULL_CODE/api/voice_call_service.py)
  → TelephonyProvider (MockTelephonyProvider / TwilioTelephonyProvider / UnconfiguredTelephonyProvider)
  → Hospital answers (0000000000 Sample)
  → GET /v1/emergency-call/{call_id}/twiml (<Say language="...">...</Say><Hangup/>)
  → POST /v1/emergency-call/{call_id}/webhook/status (playback_completed → disconnected)
```

- **Zero Secrets in APK/Frontend:** All provider credentials (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `MEDSHIELD_PUBLIC_BASE_URL`) reside strictly on the backend environment.
- **Offline / Unconfigured Fallback:** If the device is offline or no telephony credentials are configured, the UI **never** fakes `"Emergency message delivered by voice."` — it reports the exact status and offers `[ Call Manually ]` (`EmergencyCallPlugin` `ACTION_CALL` / `ACTION_DIAL`) alongside `[ Open SMS ]` and the case-specific SMS on screen.

---

## 2. Telephony Provider Configuration

Inspection of the workspace and OS environment confirmed **no telephony provider credentials are currently configured** (`UnconfiguredTelephonyProvider` is active by default).

To activate live outbound calling, set the following environment variables on the backend server before starting `uvicorn api.data_app:app`:
- `MEDSHIELD_TELEPHONY_PROVIDER=twilio` (or `mock` for controlled simulation)
- `TWILIO_ACCOUNT_SID=<your_sid>`
- `TWILIO_AUTH_TOKEN=<your_token>`
- `TWILIO_FROM_NUMBER=<your_verified_twilio_number>`
- `MEDSHIELD_PUBLIC_BASE_URL=https://<public-https-domain-for-webhooks>`
- `MEDSHIELD_HOSPITAL_PHONE=0000000000` (currently labeled `Chandrapuri District Hospital (Sample)`)

---

## 3. Spoken Message Examples & Language Support

Generated deterministically by `build_emergency_voice_script()` (`voice_call_service.py`) and `buildEmergencyVoiceScript()` (`emergencyVoiceScript.ts`), including only verified case fields (patient name/ID, age, **actual village name**, `ESC-*` danger sign, verified readings, ASHA callback):

- **English (`en-IN`):**
  `"Emergency alert from MedShield. Patient Sita Devi, aged 26 yrs, from Belwadi Tola. The identified danger sign is bleeding during pregnancy (ESC-2.1). BP 160/100. Please arrange urgent medical assessment. ASHA callback: 9876543210. This is an automated emergency notification from the ASHA worker."`
- **Telugu (`te-IN`):**
  `"మెడ్ షీల్డ్ నుండి అత్యవసర హెచ్చరిక. Rani, గ్రామం Amrapur. గుర్తించిన ప్రమాద లక్షణం: pregnancy convulsions or eclampsia sign (ESC-2.2). దయచేసి తక్షణ వైద్య పరీక్షకు ఏర్పాట్లు చేయండి. ఇది ఆశా కార్యకర్త నుండి స్వయంచాలక అత్యవసర సమాచారం."`
- **Tenglish (`te-IN`):**
  `"MedShield nundi emergency alert. Rani, village Amrapur. Gurtinchina danger sign: pregnancy convulsions or eclampsia sign (ESC-2.2). Dayachesi ventane medical assessment erpatu cheyandi. Idi ASHA worker nundi automated emergency notification."`
- **Hindi (`hi-IN`):**
  `"मेडशील्ड से आपातकालीन सूचना। Rani, ग्राम Amrapur। पाया गया खतरे का लक्षण: pregnancy convulsions or eclampsia sign (ESC-2.2)। कृपया तुरंत चिकित्सकीय जांच की व्यवस्था करें। यह आशा कार्यकर्ता की ओर से स्वचालित आपातकालीन सूचना है।"`
- **Hinglish (`hi-IN`):**
  `"MedShield se emergency alert. Rani, gaon Amrapur. Paya gaya khatre ka lakshan: pregnancy convulsions or eclampsia sign (ESC-2.2). Kripya turant medical jaanch ki vyavastha karein. Yeh ASHA worker ki taraf se automated emergency notification hai."`
- **Marathi (`mr-IN`)** and **Bengali (`bn-IN`)** are also supported. Unsupported languages return `supported: false` without silently switching to English.

---

## 4. Call Lifecycle & Automatic Hang-Up Verification

- **States handled:** `initiated`, `ringing`, `answered`, `playing_message`, `playback_completed`, `disconnected`, `busy`, `no_answer`, `rejected`, `network_failure`, `provider_failure`, `provider_unconfigured`, `offline_unreachable`.
- **Hang-up strictly after playback:** `CallRecord` sets `playback_confirmed = True` only on `playback_completed` and `auto_disconnected = True` only when `disconnected` follows `playback_completed`; TwiML places `<Hangup/>` strictly after `<Say language="...">...</Say>`.
- **Safety & Idempotency:** Rejects `user_initiated=False`, blocks duplicate `request_id` / active calls to the same destination, and never retries automatically.

---

## 5. Automated Test Results

- **Python (`python -m pytest tests/test_emergency_voice_call.py tests/test_phase6_api_and_submission.py -q`):** **25 passed in 2.46s**
  - Covers message generation, village inclusion, all 7 languages, explicit unsupported-language rejection, `user_initiated=True` guard, `MockTelephonyProvider` full lifecycle + hangup after playback, idempotency, `busy`/`no_answer`/`rejected`/`network_failure`/`provider_failure`, `UnconfiguredTelephonyProvider`, and FastAPI routes + TwiML `<Say>...<Hangup/>`.
- **Frontend (`npx tsc --noEmit` + `npx vitest run`):** **0 TypeScript errors; 14 / 14 test files passed, 56 / 56 tests passed**
  - Includes [automatedVoiceCall.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/__tests__/automatedVoiceCall.test.ts) and [emergencySmsAndCall.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/__tests__/emergencySmsAndCall.test.ts).
- **Live Calls Placed During Tests:** **0** (all automated tests used `MockTelephonyProvider` and mocked `fetch`).

---

## 6. APK Build & Moto G64 Installation

- **Gradle Build (`.\gradlew.bat :app:assembleDebug`):** **BUILD SUCCESSFUL in 39s**
- **APK Size:** `1,206,870,844` bytes (`1,150.96 MiB`)
- **APK SHA-256:** `3E30F63FD11B52B0991D5106C37FA780D4AA1CC48C2E9DE556C5A6D6B8042F10`
- **ADB Install (`adb install -r` onto `ZA222MJZQZ`):** **Success** (SQLite data preserved).

---

## 7. Remaining Blockers for Live PSTN Calling

1. **Telephony Provider Credentials:** Set `MEDSHIELD_TELEPHONY_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, and `MEDSHIELD_PUBLIC_BASE_URL` on the backend host.
2. **Destination Verification:** Confirm `0000000000` is the intended hospital number for a controlled live test.
3. **Uncommitted Working Tree:** No Git commits or pushes were made, per instructions.
