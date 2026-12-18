# MedShield — Case-Specific Emergency SMS & One-Tap Direct Hospital Call Report

**Date:** `2026-12-18` (`+05:30`)  
**Target Device:** Motorola Moto G64 5G (`ZA222MJZQZ`, Android `15`, `arm64-v8a`)  
**Installed Package:** `org.chandrapuri.swasthyasaathi` (`adb install -r`, existing SQLite data preserved)

---

## 1. Case-Specific Emergency SMS (`referralSms.ts` & `useAI.ts`)

### Central Contact Configuration
- **File:** [emergencyContacts.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/config/emergencyContacts.ts)
- **Sample Hospital Number:** `6304088189` (`SAMPLE_HOSPITAL_PHONE`, `SAMPLE_EMERGENCY_SMS_RECIPIENT`)
- **Label:** `Chandrapuri District Hospital (Sample)` — clearly marked as a sample contact in one central module for easy replacement.

### Verified Case-Specific Data Fields
Populated by `buildCaseEmergencySms()` strictly from verified records (`MemberProfileOut`, `AuthSession`, `EscalationAlertItem`, and `ESC-*` danger hits), omitting unavailable optional fields rather than emitting blank placeholders:
- **Patient:** `[Name], [Age]` (or `ID [member_id]` / `HH [household_id]` if name is unavailable; age formatted from `age_days`)
- **Location:** `[Village]` (omitted if unavailable)
- **Danger sign:** Deterministic label mapped from `ESC-*` section IDs or verified alert title (never fabricating a diagnosis)
- **Verified readings (optional):** `BP`, `Hb`, `MUAC`, `RBS` from `MemberProfileOut` only when present
- **ASHA contact:** ASHA name, ID, and verified mobile identifier when available

### Deterministic Localized Templates (5 Languages)
`buildCaseEmergencySms()` uses deterministic templates matching `metadata.detected_language`:
- **English:**
  ```text
  EMERGENCY — MedShield
  Patient: Sita Devi, 26 yrs
  Location: Belwadi Tola
  Danger sign: Pregnancy bleeding danger sign (ESC-2.1)
  Readings: BP 160/100
  Please arrange urgent medical assessment.
  ASHA: 9876543210
  ```
- **Hinglish:** `EMERGENCY — MedShield` / `Mareez:` / `Gaon/Location:` / `Khatre ka lakshan:` / `Kripya turant medical jaanch ki vyavastha karein.`
- **Hindi (Devanagari):** `आपातकाल (EMERGENCY) — MedShield` / `रोगी:` / `स्थान:` / `खतरे का लक्षण:` / `कृपया तुरंत चिकित्सकीय जांच की व्यवस्था करें।`
- **Telugu:** `అత్యవసర సమాచారం (EMERGENCY) — MedShield` / `రోగి:` / `గ్రామం/ప్రాంతం:` / `ప్రమాద లక్షణం:` / `దయచేసి తక్షణ వైద్య పరీక్షకు ఏర్పాట్లు చేయండి.`
- **Tenglish:** `EMERGENCY — MedShield` / `Patient:` / `Location:` / `Danger sign:` / `Dayachesi ventane medical assessment erpatu cheyandi.`

### Open SMS Workflow
- Clicking **Open SMS** launches `sms:6304088189?body=...` via `buildEmergencySmsLaunchUri()`, opening the Android SMS app with recipient `6304088189` and the localized message prefilled for ASHA review. **SMS is never sent automatically.**

---

## 2. One-Tap Direct Hospital Call (`EmergencyCallPlugin.java` & `emergencyCallService.ts`)

- **Native Plugin:** [EmergencyCallPlugin.java](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/EmergencyCallPlugin.java) (registered in [MainActivity.java](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/MainActivity.java))
- **Manifest Permissions:** [AndroidManifest.xml](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml) declares `android.permission.CALL_PHONE`, optional `android.hardware.telephony`, and `<queries>` intents for `ACTION_CALL` and `ACTION_DIAL` (`tel` scheme).
- **Direct Call Behavior:**
  - Tapping **Call Hospital** in [ChatMessage.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/dashboard/ChatMessage.tsx) or [AlertCard.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/alerts/AlertCard.tsx) invokes `callHospitalDirect('6304088189')`.
  - When `CALL_PHONE` is granted, `EmergencyCallPlugin` launches `Intent(Intent.ACTION_CALL, tel:6304088189)` immediately without a confirmation dialog or dialer middle step.
  - **Duplicate Call Protection:** Atomic `2,500 ms` debounce in both `emergencyCallService.ts` and `EmergencyCallPlugin.java` blocks rapid repeated taps.
  - **Privacy:** Logs only generic call-launch status (`action_call_launched` / `dialer_fallback`), never patient names or phone numbers.

### Permission Behaviour
- **One-time setup:** [AIAssistantPage.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/AIAssistantPage.tsx) offers a compact **Enable Direct Call** strip when `CALL_PHONE` is in `prompt` state; once granted, it is remembered and never prompts again.
- **Denied / Revoked Fallback:** Checked on every tap via `ContextCompat.checkSelfPermission`; if denied or revoked, `EmergencyCallPlugin` safely falls back to `Intent.ACTION_DIAL` and surfaces an **App Settings** recovery button (`Settings.ACTION_APPLICATION_DETAILS_SETTINGS`).

---

## 3. Automated Test Results

- **TypeScript (`npx tsc --noEmit`):** **0 errors**
- **Frontend Vitest (`npx vitest run`):** **13 / 13 test files passed, 52 / 52 tests passed**
  - Includes all 8 test cases in [emergencySmsAndCall.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/utils/__tests__/emergencySmsAndCall.test.ts) covering scenarios 1–11 (case-specific SMS, prefilled recipient URI, `ACTION_CALL` launch, `CALL_PHONE` granted without re-prompt, denied/revoked `ACTION_DIAL` fallback, anti-double-tap debounce, missing patient fields, distinct `ESC-*` danger signs, all 5 languages, and non-emergency messages hiding emergency buttons).
- **Note:** Automated tests mocked the native plugin without placing an actual call to `6304088189`.

---

## 4. APK Build & Moto G64 Installation Result

- **Build:** `.\gradlew.bat :app:assembleDebug` → **BUILD SUCCESSFUL in 49s**
- **APK Path:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`
- **APK Size:** `1,206,870,844` bytes (`1,150.96 MiB`)
- **APK SHA-256:** `9BD0B5EDCAC899BDD7382A806C36D1FEB23478C04020870F43B55DA7840FC06F`
- **ADB Install (`adb install -r` onto `ZA222MJZQZ`):** **Success** (existing application data preserved; `android.permission.CALL_PHONE` declared in package).

---

## 5. Remaining Limitations

- **Live Cellular Call & SMS App Handoff:** Automated tests verified intent construction and permission states without placing a real call; live carrier calling to `6304088189` and Android SMS app handoff await manual tap testing on the installed Moto G64.
- **Uncommitted Changes:** Per instructions (`No commits or pushes`), all changes remain uncommitted in the working tree for manual testing first.
