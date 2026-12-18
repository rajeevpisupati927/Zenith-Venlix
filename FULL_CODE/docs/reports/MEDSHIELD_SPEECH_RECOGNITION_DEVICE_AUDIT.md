# MedShield — Critical Speech Recognition Device Audit (`CPH2491`, Android 16)

**Audit Date:** `2026-12-18` (`+05:30`)  
**Mode:** Read-only ADB + live WebView capability/probe audit & source-code trace (no production code modified, no APK rebuilt/reinstalled, no data cleared, no cloud models downloaded).  
**Target Device Under Investigation:** OnePlus Nord 3 5G (`CPH2491`), ADB serial `55GQWWTCMZNN4PGY`, Android `16` (API `36`).

---

## 1. Executive Summary & Root Cause

MedShield's speech-to-text does **not** fail because of a missing microphone permission or broken Android 16 `SpeechRecognizer` service — live probing on `55GQWWTCMZNN4PGY` confirmed `RECORD_AUDIO` is granted, `AiAiSpeechRecognitionService` starts cleanly, and **British English (`en-GB`) offline transcription succeeds** (`"I'm broken"`, `micInitMs: 477 ms`).

Instead, **Hindi (`hi-IN`) and Telugu (`te-IN`) speech recognition fail on this OnePlus Nord 3 due to four interacting code and device-pack gaps:**

1. **`com.google.android.as` (`AiAiSpeechRecognitionService`) only has `["en-GB"]` installed offline** on this device (`swasthya_voice_prefs.xml`: `installed_on_device_csv = "en-GB"`). Neither `hi-IN` nor `en-IN` is downloaded, and **`te-IN` (Telugu) is not supported at all** in `supportedOnDeviceLocales`.
2. **Single-pack trap locks out Telugu Vosk and multi-language detection ([OfflineVoicePlugin.java](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L549-L578), [lines 681–733](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L681-L733)):** Because `installedMedshieldLocales = ["en-GB"]` is non-empty, `onDeviceOfflineVerified = true`. Every tap routes to `android-on-device` with `targetLocales = ["en-GB"]` (`size == 1`), which:
   - **Skips Android 14+ multi-language detection/switching** (`if (Build.VERSION.SDK_INT >= 34 && targetLocales.size() > 1)` evaluates to `false`).
   - **Never reaches the bundled Telugu Vosk model** (`assets/vosk-model-small-te`), even though Vosk is bundled and preloaded in RAM (`modelPreloaded: true`, `modelState: "ready"`, `3,770 ms`), because `onReadyForSpeech` succeeds under `en-GB`!
3. **`startListening` completely ignores `options.locale` ([OfflineVoicePlugin.java#L602-L621](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L602-L621), [VoiceNoteControl.tsx#L139](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/common/VoiceNoteControl.tsx#L139)):** Frontend hardcodes `startListening('auto')` without a language picker, and Java never reads `call.getString("locale")`, so the ASHA cannot select Telugu (`Vosk`) or Hindi explicitly.
4. **Missing bundled Vosk models for English & Hindi ([OfflineVoicePlugin.java#L105-L108](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L105-L108)):** `VOSK_LOCALE_MODELS` defines slots for `te-IN`, `en-IN`, and `hi-IN`, but only `vosk-model-small-te` is packaged in APK assets (`bundledVoskLocales: ["te-IN"]`). Furthermore, if an on-device error occurs after `onReadyForSpeech` resolves (`startResolved[0] == true`), lines `871–876` refuse to fall back to Vosk.

---

## 2. Phase 1 — OnePlus Nord 3 (`CPH2491`) ADB Diagnostics

| Check | Observed Evidence on `55GQWWTCMZNN4PGY` |
|---|---|
| Device Model & Build | `OnePlus` `CPH2491`, Android `16` (API `36`), `arm64-v8a`, `CPH2491_16.0.5.1303(EX01)` |
| App Permission (`RECORD_AUDIO`) | `granted=true`, flags `[USER_SET\|USER_SENSITIVE_WHEN_GRANTED\|USER_SENSITIVE_WHEN_DENIED]` |
| AppOps (`RECORD_AUDIO`) | `Uid mode: RECORD_AUDIO: foreground`; `RECORD_AUDIO: allow` |
| Microphone Feature | `pm has-feature android.hardware.microphone` → `true` |
| Default `voice_recognition_service` | `com.google.android.tts/com.google.android.apps.speech.tts.googletts.service.GoogleTTSRecognitionService` (`versionCode=210704080`, `googletts.google-speech-apk_20261123.02_p0.1028560934`) |
| Installed `RecognitionService` Providers (`pm query-services`) | 1. `com.google.android.as/...AiAiSpeechRecognitionService` (`versionCode=15043370`, `B.32.playstore.oemfull.1033435992`, handles `createOnDeviceSpeechRecognizer`)<br>2. `com.google.android.tts/...GoogleTTSRecognitionService`<br>3. `com.google.android.googlequicksearchbox` (`versionCode=301844502`) |
| Persisted On-Device Probe (`swasthya_voice_prefs.xml`) | `installed_on_device_csv = "en-GB"` |
| Live `OfflineVoice.getCapabilities()` | `supported: true`, `onDeviceAvailable: true`, `engine: "android-on-device"`, `installedOnDeviceLocales: ["en-GB"]`, `bundledVoskLocales: ["te-IN"]`, `modelPreloaded: true`, `modelState: "ready"`, `modelLoadMs: 3770` |
| Supported Downloadable On-Device Locales (`AiAi`) | `en-US`, `de-DE`, `es-ES`, `fr-FR`, `it-IT`, `en-AU`, `en-IE`, `en-SG`, `ja-JP`, `de-AT`, `de-BE`, `de-CH`, `en-CA`, `en-IN`, `es-US`, `fr-BE`, `fr-CA`, `fr-CH`, `hi-IN`, `id-ID`, `it-CH`, `ko-KR`, `pt-BR`, `th-TH`, `cmn-Hans-CN`, `cmn-Hant-TW`, `pl-PL`, `ru-RU`, `tr-TR`, `vi-VN` (**`te-IN` absent**) |

### Relevant Live Probe & Logcat Evidence
- User session traces prior to probe (`14:17:24` – `14:19:08`) showed `ServiceConnector` repeatedly binding and unbinding `com.google.android.as/...AiAiSpeechRecognitionService` in `2–4 s` intervals.
- Controlled WebView CDP probe on `55GQWWTCMZNN4PGY`:
  ```text
  OfflineVoicePlugin: Started Android on-device SpeechRecognizer session #9 primary=en-GB allowed=[en-GB]
  AiAi    : AiAiSpeechRecognitionService#onStartListening
  AiAi    : AiAiSpeechRecognitionService#onStopListening
  ```
  - Returned `voicePartial`: `"I"` → `"I'm"` → `"I'm bro"` → `"I'm broken"` and `voiceResult`: `transcript: "I'm broken"`, `detectedLocale: "en-GB"`, `engine: "android-on-device"`, `firstPartialMs: 2029`, `stopFlushMs: 129`.

---

## 3. Phase 2 — MedShield Speech Pipeline Source Audit

| Component / File | Verified Behavior & Defects Found |
|---|---|
| [AndroidManifest.xml](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/AndroidManifest.xml#L44-L65) | Declares `RECORD_AUDIO` and `<queries>` intents for `RecognitionService` and `RECOGNIZE_SPEECH`. No manifest blocker. |
| [MainActivity.java](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/MainActivity.java#L64) | Registers `OfflineVoicePlugin.class` cleanly in `onCreate`. |
| [OfflineVoicePlugin.java](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L104-L108) | `VOSK_LOCALE_MODELS` maps `te-IN` (`vosk-model-small-te`), `en-IN` (`vosk-model-small-en-in`), `hi-IN` (`vosk-model-small-hi`); only `vosk-model-small-te` exists in APK assets. |
| `OfflineVoicePlugin.probeOnDeviceSupportAsync()` ([lines 281–429](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L281-L429)) | Checks `createOnDeviceSpeechRecognizer` (`com.google.android.as`), filters by `en`/`hi`/`te` prefixes. Finding `en-GB` marks `onDeviceOfflineVerified = true`. On timeout/error with empty cache, defaults blindly to `["en-IN"]`. |
| `OfflineVoicePlugin.startListening()` & `startAndroidOnDeviceRecognition()` ([lines 602–734](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L602-L734)) | **Bug 1:** Ignores `call.getString("locale")`. **Bug 2:** When `installedMedshieldLocales = ["en-GB"]`, `targetLocales.size() == 1` skips `EXTRA_ENABLE_LANGUAGE_DETECTION` / `EXTRA_ENABLE_LANGUAGE_SWITCH`, locking recognition to `en-GB` and never invoking Telugu Vosk. |
| `OfflineVoicePlugin.onError()` ([lines 852–900](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/OfflineVoicePlugin.java#L852-L900)) | **Bug 3:** After `onReadyForSpeech` resolves `startCall` (`startResolved[0] == true`), `ERROR_LANGUAGE_NOT_SUPPORTED` / `ERROR_LANGUAGE_UNAVAILABLE` calls `rejectAfterStartOrFallback()` instead of switching to Vosk. |
| [offlineVoiceService.ts](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/services/voice/offlineVoiceService.ts#L312-L324) | Passes `{ locale }` cleanly to Capacitor bridge, but plugin discards it. |
| [VoiceNoteControl.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/common/VoiceNoteControl.tsx#L139) & [AIAssistantPage.tsx](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/AIAssistantPage.tsx#L531-L541) | Hardcodes `startListening('auto')` (`no language selector`), displays `"Listening (Offline auto-detect)"`, and does not surface which language packs are actually available offline on error before `stopListening()`. |

---

## 4. Language & Offline Capability Matrix on `CPH2491` (Current APK)

| Language | Current Engine Selected | Actual Observed Status on `CPH2491` Offline | Why |
|---|---|---|---|
| **English (`en-GB`)** | `android-on-device` (`AiAi`) | **WORKS** (verified live: `"I'm broken"`) | `en-GB` pack is installed in `com.google.android.as`; however Indian English (`en-IN`) is not installed. |
| **Hindi (`hi-IN`)** | `android-on-device` locked to `en-GB` | **FAILS** (transcribes English phonemes or `ERROR_NO_MATCH`) | `hi-IN` pack is not installed in `com.google.android.as`, and `vosk-model-small-hi` is not bundled in APK assets. |
| **Telugu (`te-IN`)** | `android-on-device` locked to `en-GB` (never reaches Vosk) | **FAILS** (`te-IN` unsupported in `AiAi`, Vosk bypassed) | `com.google.android.as` does not support `te-IN` at all, and `OfflineVoicePlugin` never routes to bundled `vosk-model-small-te` when `en-GB` exists. |

---

## 5. Phase 3 — Comparison With Previous Phone (Moto G64 5G, `ZA222MJZQZ`)

| Dimension | OnePlus Nord 3 (`55GQWWTCMZNN4PGY`, Connected) | Moto G64 5G (`ZA222MJZQZ`, Disconnected) |
|---|---|---|
| Android Version / SDK | Android `16` (API `36`) | Android `15` (API `35`) |
| `voice_recognition_service` | `GoogleTTSRecognitionService` (`com.google.android.tts`) | Not queried live in this session *(requires connecting Moto G64)* |
| On-Device Provider (`createOnDeviceSpeechRecognizer`) | `AiAiSpeechRecognitionService` (`com.google.android.as` v15043370) | Used same `OfflineVoicePlugin` `createOnDeviceSpeechRecognizer` codepath |
| Installed On-Device Packs (`installed_on_device_csv`) | `["en-GB"]` only (`verified live`) | **Unverified live** *(requires Moto G64 connection for identical `getCapabilities()` dump)* |
| Why Behaviour Differed | Single preinstalled `en-GB` pack traps `OfflineVoicePlugin` in `en-GB`-only mode (disabling multi-language auto-detect and blocking Vosk). | Either multiple `en-IN`/`hi-IN` packs were installed in `com.google.android.as` (enabling API 34+ multi-lang switching), or zero target packs were installed (causing `onDeviceOfflineVerified=false` and automatic Vosk routing). |

---

## 6. Recommended Implementation Plan (Pending User Approval)

1. **Fix `OfflineVoicePlugin.startListening()` to Honour Requested Locale & Per-Language Routing (`OfflineVoicePlugin.java`):**
   - Read `locale` (`'auto'`, `'en-IN'`, `'hi-IN'`, `'te-IN'`) from `PluginCall` instead of ignoring it.
   - **Telugu (`te-IN`)**: Route directly to bundled **`vosk-model-small-te`** (since Android `AiAi` does not support `te-IN`).
   - **Hindi (`hi-IN`) & English (`en-IN` / `en-GB`)**:
     - Use bundled Vosk when a locale's Vosk model is packaged (`vosk-model-small-hi` / `vosk-model-small-en-in`) OR `AiAi` `createOnDeviceSpeechRecognizer` **only if that exact language family (`hi` / `en`) is present in `installedMedshieldLocales`**.
     - Never send `hi-IN` speech into an `en-GB`-only `AiAi` recognizer. If `hi-IN` is requested without an installed `hi-IN` pack and without bundled `vosk-model-small-hi`, emit an explicit `unsupported_locale` message (optionally offering Android `triggerModelDownload` only when the user explicitly requests pack setup online).
   - **Offline Language Packaging Option:** To guarantee 100% zero-setup offline Hindi and Indian English on fresh phones (like this OnePlus Nord 3) without Google Account / `AiAi` downloads, bundle `vosk-model-small-hi` (~42 MB) and `vosk-model-small-en-in` (~36 MB) into `assets/`, using the slots already defined in `VOSK_LOCALE_MODELS`.
2. **Add Compact Voice Language Toggle (`Auto`, `EN`, `HI`, `TE`) in UI (`VoiceNoteControl.tsx` & `AIAssistantPage.tsx`):**
   - Query `getCapabilities()` on mount so the UI shows accurate offline availability per language (e.g., on `CPH2491` today: `EN` ready via `en-GB`, `TE` ready via bundled Vosk, `HI` requires Hindi pack or bundled Vosk).
   - Keep `TE` one-tap offline via Vosk even when `en-GB` is installed in Android System Intelligence.
3. **Fix Error Fallback & Silence Handling (`OfflineVoicePlugin.java`):**
   - Always include `buildDiag()` (including `installedOnDeviceLocales` and `bundledVoskLocales`) on `voiceError` events so diagnostics render clearly in `VoiceReviewPanel`.
   - Fix lines `871–876` so mid-session `ERROR_LANGUAGE_UNAVAILABLE` cleanly triggers Vosk when applicable instead of failing silently.

### Risks & Limitations
- Adding `vosk-model-small-hi` (~42 MB) + `vosk-model-small-en-in` (~36 MB) increases APK size by ~78 MB (from `1,150.96 MiB` to `~1,229 MiB`), whereas relying on `com.google.android.as` requires the device user to download `hi-IN` and `en-IN` offline speech packs once over Wi-Fi/data.
- Code-mixed sentences (Hinglish/Tenglish spoken within one utterance) still have lower accuracy on single-language Vosk models than on multi-pack Android 14+ `LANGUAGE_SWITCH_BALANCED` when both `en-IN` and `hi-IN` `AiAi` packs are installed.
- Moto G64 exact `installed_on_device_csv` comparison remains unverified until Moto G64 is reconnected for the identical read-only probe.
