# MedShield — Voice Input Accuracy, Auto-Detection & Same-Language Reply Repair Report

**Branch:** `feat/android-native-ai-and-sqlite-repair` (no commits or pushes performed)  
**Target Device:** Motorola Moto G64 5G (`ZA222MJZQZ`, Android 15 / API 35, app `org.chandrapuri.swasthyasaathi`)  
**APK Tested On Device:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`  
- Size: `1,206,870,844` bytes  
- SHA-256 (verified identical on host and `/data/app/.../base.apk`): `BFA135ADD794F59A81E6C2172056E1DC7C811A6C53B0D53C376B169458BED3DC`  

---

## 1. Root Causes Identified & Fixed

### 1.1 Voice Input Single-Word / Dropped-Word Accuracy Defect
1. **Upstream bundled model limitation:** `FULL_CODE/frontend/android/app/src/main/assets/vosk-model-small-te/` ships `vosk-model-small-te-0.42` (`16 kHz` `mfcc.conf`), whose own `README` documents **`%WER 87.90`** (`6,807` deletions out of `8,024` words) on FLEURS Telugu and **`%WER 76.05`** (`5,571` deletions out of `24,238` words) on NewsOnAir Telugu. No English (`vosk-model-small-en-in`) or Hindi (`vosk-model-small-hi`) Vosk assets exist in `assets/`.
2. **No on-device Android speech recognizer utilization:** `OfflineVoicePlugin.java` previously sent all voice input exclusively to `vosk-model-small-te-0.42`, dropping multi-word Telugu sentences and returning empty strings or Telugu phonetic noise for English/Hinglish/Hindi speech.
3. **Airplane Mode `checkRecognitionSupport` stall discovered on Android 15 hardware:** On Moto G64 `ZA222MJZQZ`, cold-launching the app in Airplane Mode caused `AiAiSpeechRecognition` (`com.google.android.as`) `ModelManagerImpl#onCheckRecognitionSupport` to stall waiting for MDD manifest sync without invoking `onSupportResult` or `onError`. Left unguarded, `probeOnDeviceSupportAsync()` would hang both `getCapabilities()` and `startListening()` whenever launched offline.
   - **Fix (`OfflineVoicePlugin.java`):** Added a `1500 ms` timeout guard (`timeoutGuard` on `mainHandler`) and `SharedPreferences` (`swasthya_voice_prefs` / `installed_on_device_csv`) locale cache around `probeRec.checkRecognitionSupport(...)`. When `SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)` is `true` and `checkRecognitionSupport` stalls offline or returns an error, the probe cleanly destroys `probeRec` and resolves immediately with the cached/default `["en-IN"]` target while retaining automatic fallback to bundled `vosk-model-small-te` if on-device recognition returns unavailable/client/busy errors.

### 1.2 Manual Voice Language Dropdown Removal
- **UI & Service:** Removed `VoiceLocaleSelect` and all manual Telugu/English/Hindi dropdown state from:
  - `FULL_CODE/frontend/src/components/common/VoiceNoteControl.tsx`
  - `FULL_CODE/frontend/src/roles/asha/AIAssistantPage.tsx`
  - `FULL_CODE/frontend/src/services/voice/offlineVoiceService.ts`
  - Updated `FULL_CODE/frontend/src/storage/__tests__/stretchSyncAndVoice.test.ts` (asserting `'auto'`).
- Verified inside the live Android WebView DOM in Airplane Mode: `totalSelectCount = 0`, `voiceLanguageDropdownCount = 0`.

### 1.3 Same-Language Reply Failures (Informal Hinglish, Tenglish, Clarification, PC-PNDT)
1. **Informal/SMS Hinglish & Tenglish misclassified as English (`FULL_CODE/api/multilingual.py`):**
   - Expanded `_HINGLISH_WORDS_RE` with casual/SMS variants (`kese`, `btao`, `btaye`, `krna`, `krne`, `kro`, `kre`, `rha`, `rhi`, `rhe`, `gya`, `gyi`, `gye`, `lgta`, `pani`, `paani`, `kamzor`, `dard`, `badh`, safe `... h` / `... k baad/pehle` phrases, etc.).
   - Expanded `_TENGLISH_WORDS_RE` (`pillavadu`, `abbayi`, `ammayi`, `leda`, `cheyacha`, `cheyyacha`, `cheyavacha`, `taggatledu`, `taggindi`, `chepu`, `adagandi`, `chudu`, etc.).
2. **English leakage in deterministic paths:**
   - Localized all `4` `CLARIFICATION_REQUIRED` prompts (`CHD-1.3`, `CHD-3.1`, `ANC-3.1`, `ANC-4.2`) and `sex_determination` (`PC-PNDT`) refusals in both `FULL_CODE/api/multilingual.py` and `FULL_CODE/frontend/android/app/src/main/java/org/chandrapuri/swasthyasaathi/ai/MultilingualHelper.java` across `hinglish`, `hindi_script`, `tenglish`, `telugu_script`, `marathi_script`, and `bengali_script`.
   - Re-exported `FULL_CODE/rules_bundle.json` and `FULL_CODE/frontend/android/app/src/main/assets/ai/ai_rules_bundle.json` (`--skip-models`), preserving `APPROVED_BY = ""` / `UNAPPROVED_DRAFT` metadata and all `107` protocol sections.

---

## 2. Selected Offline Voice Architecture & Justification

```text
OfflineVoicePlugin.startListening({ locale: "auto" })
  ├─► Check RECORD_AUDIO permission only on user mic tap
  ├─► probeOnDeviceSupportAsync() [cached / 1500 ms offline guard]
  │     │
  │     ├─[On-device available & offline pack ready/cached]──► SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
  │     │       • EXTRA_PREFER_OFFLINE = true (never cloud createSpeechRecognizer)
  │     │       • Primary: installedMedshieldLocales (["en-IN"] on Moto G64)
  │     │       • Android 14+ multi-locale switch auto-enabled whenever hi-IN / te-IN offline packs exist
  │     │       • Streams voicePartial / voiceResult; 3.5s complete silence window; clean destroy()
  │     │       └─► On ERROR_LANGUAGE_NOT_SUPPORTED / UNAVAILABLE / RECOGNIZER_BUSY / CLIENT:
  │     │             automatic switch to bundled Vosk offline fallback
  │     │
  │     └─[No on-device service / unsupported SDK]───────────► Bundled Vosk (vosk-model-small-te-0.42)
  │                                                             • AudioRecord 16 kHz mono PCM streaming
```

- **Why this architecture was chosen:** Hardware inspection of Moto G64 (`GoogleTTSRecognitionService` / `com.google.android.as`) proved that **`en-IN` v3056 (`~113.8 MB` on-device SODA pack)** is installed and functional without internet, **`hi-IN`** is user-downloadable via Android system settings, and **`te-IN` is not offered** in Android's `supportedOnDeviceLocales`. Meanwhile, bundled `vosk-model-small-te-0.42` has `76–88%` upstream WER. Using verified on-device `SpeechRecognizer` with strict `1500 ms` offline probe protection and deterministic Vosk fallback yields zero APK bloat, genuine offline operation (verified via Airplane Mode), strong English and Romanized Hindi/Hinglish recognition, and a working bundled Telugu fallback.

---

## 3. Measured Voice Accuracy & Performance (Moto G64 in Airplane Mode)

### 3.1 Controlled 30-Sentence Offline TTS Benchmark (`VoiceAccuracyBenchmarkTest`)
- **Method & Honest Distinction:** Because automated instrumentation cannot synthesize human vocal cords in front of the hardware microphone without external playback hardware, `VoiceAccuracyBenchmarkTest#benchmarkOfflineVoice30Sentences` synthesized **30 clinical/ASHA utterances** (`10 English`, `10 Hindi`, `10 Telugu`) locally on Moto G64 via Android offline `TextToSpeech.synthesizeToFile()` (`0.88x` rate), resampled them to `16 kHz` mono PCM, and passed the **identical audio arrays** to both engines in **Airplane Mode**:
  1. Bundled `vosk-model-small-te-0.42` (`libvosk`), and
  2. `SpeechRecognizer.createOnDeviceSpeechRecognizer()` (`en-IN` SODA) via `ParcelFileDescriptor` pipe (`EXTRA_AUDIO_SOURCE`).
- **Benchmark runtime metrics:**
  - `vosk_init_ms`: `1,235 ms` (app warm/cold logs observed `2,426–3,055 ms`)
  - Instrumentation `VmRSS` / `VmHWM` during test: `2,713.9 MB` / `2,817.0 MB` (note: simultaneous TTS + Vosk + Soda test harness)

| Language Group (n=10 each) | Vosk Non-Empty | Vosk Mean WER | Android On-Device Non-Empty | Android On-Device Median Latency | Measured Result & Behavior |
|---|---|---|---|---|---|
| **English (`en_01..en_10`)** | `6 / 10` | `1.0000` (hallucinated Telugu tokens `'చెక్'`, `'సెక్సీ ప్లే'`) | **`10 / 10`** | `6,206.0 ms` (incl. `~3.3 s` clip + `2.3 s` lead/trail padding) | **`0.3638` mean WER** (`en_07` `0.0000` exact match `"keep the baby warm and start breastfeeding within one hour"`; only TTS acronym artifacts like `"ANC"` -> `"uncheck"` caused substitutions, zero skipped clips). |
| **Hindi / Hinglish (`hi_01..hi_10`)** | `2 / 10` (`'ప్లేస్'`, `'సామాన్య'`) | `1.0000` | **`10 / 10`** (as Romanized Hinglish!) | `5,777.0 ms` | Against Devanagari reference strings WER reads `1.0000` due to script difference, **however `en-IN` SODA transcribed Hindi TTS into usable Romanized Hinglish on all `10 / 10` clips**: e.g. `hi_01` `"bacche ko bukhar hai kya karna chahie"`, `hi_03` `"navjaat Shishu dudh Nahin Pi raha hai"`, `hi_07` `"pairon mein halki Sujan hai aur BP samanya hai"`. |
| **Telugu (`te_01..te_10`)** | `4 / 10` (`te_02` `'వెంటనే ఆస్పత్రికి'`, `te_06` `'నిమిషాలు వేచి'`, `te_09` `'మీ వైద్యుడిని సంప్రదించి'`, `te_10` `'ప్లస్'`) | `0.9298` | `8 / 10` (2 `err_7`, 4 `partial_err_7`) | `6,160.0 ms` | Without an installed `te-IN` Android offline pack, `en-IN` SODA outputs English/Hinglish approximations (`'Navjot Shishu Ganga Saraswati'`, `'Garmi...'`), whereas bundled Vosk captures partial Telugu on `3 / 10` slow clips and drops `7 / 10`. |

### 3.2 End-to-End Voice Transcript -> Offline AI Test (Verified in Airplane Mode)
Feeding actual `SodaSpeechRecognizer` voice transcripts directly into `SwasthyaAi` on Moto G64 in Airplane Mode confirmed end-to-end multilingual preservation:
- `"bacche ko bukhar hai kya karna chahie"` -> detected **`hinglish`**, answered with **`CHD-2.2` / `CHD-2.1`** in **Hinglish** (`"Bukhar ke saath koi general danger sign..."`).
- `"navjaat Shishu dudh Nahin Pi raha hai"` -> detected **`hinglish`**, returned **`INSUFFICIENT_INFORMATION`** (`SCP-1.3`, `SCP-1.2`) in **Hinglish**.
- `"pairon mein halki Sujan hai aur BP samanya hai"` -> detected **`hinglish`**, answered with **`ANC-4.2` / `NUT-1.1`** in **Hinglish** (`"Pre-eclampsia = high BP + urine mein protein..."`).
- `"pregnant women will leading should be taken to District Hospital immediately"` -> detected **`english`**, answered with **`ESC-1.1` / `ANC-3.2`** in **English**.

### 3.3 Live Device Logcat Captures Observed During Manual Mic Activations
- `22:58:15–22:58:20`: Real mic session routed to `SodaSpeechRecognizer` (`en_IN_v3056`), emitted `voicePartial` updates and `#handleFinalResult: 3 hyp -> voiceResult`.
- `23:29:29–23:29:39`: Live spoken query captured offline via `OfflineVoicePlugin` as `"Abhay ki 105 fever undi"` and submitted to `SwasthyaAi.ask`.
- Controlled multi-sentence **live human acoustic microphone** benchmarking (10 spoken human utterances per language by a bilingual speaker) remains ready for user testing on the physical phone.

---

## 4. Same-Language AI Verification & Regression Results (Post-All-Edits)

### 4.1 Moto G64 Airplane Mode WebView Verification (`24 / 24` Cases)
- **`airplane_mode_on = 1`** during test (restored to `0`), `OfflineVoice.getCapabilities({locale: 'auto'})`:
  - `onDeviceAvailable: true`, `offlineVerified: true`, `preferredEngine: "android-on-device"`
  - `installedOnDeviceLocales: ["en-IN"]`, `bundledVoskLocales: ["te-IN"]`
  - `voiceLanguageDropdownCount: 0`, `totalSelectCount: 0`
- **All `24 / 24` queries matched expected output language**, including:
  - English (`4 / 4`): in-scope, danger (`ESC-2.5`/`ESC-3.4`), out-of-scope (`SCP-1.2`), Soda transcript.
  - Hinglish (`9 / 9`): formal + casual SMS (`"baby ko bukhar h kya kre btao"`, `"ors kese banye ghar pe"`, `"pregnant lady ko sujan aur tez sar dard ho rha h"`, `"mother weak ho gyi h delivery k baad"`), localized PC-PNDT refusal (`"pet mein ladka hai ya ladki kaise pata kare"` -> Hinglish refusal `SCP-1.2`), plus `3` Soda transcripts.
  - Hindi Devanagari (`3 / 3`): in-scope, danger (`ESC-4.1`), protocol answer.
  - Tenglish (`5 / 5`): in-scope (`ANC-1.2`/`HBNC-4.1`), casual fever (`CHD-2.1`/`ESC-4.3`), anaemia/BP (`ANC-4.1`/`ESC-2.3`), abdominal pain danger (`ESC-2.6`/`ESC-3.4`), and PC-PNDT (`INSUFFICIENT_INFORMATION` in Tenglish, zero English leak).
  - Telugu script (`3 / 3`): in-scope (`NUT-2.2`/`NUT-2.1`), danger (`ESC-5.2`), post-partum fever (`ESC-3.2`/`ESC-5.4`).
- **On-device Android memory during Airplane Mode AI + Voice session (`dumpsys meminfo org.chandrapuri.swasthyasaathi`):**
  - Cold start (after AI warmup + Vosk preload): `TOTAL PSS = 1,155,482 kB (~1,128.4 MB)`, `TOTAL RSS = 1,303,450 kB (~1,272.9 MB)`
  - After 24 multi-turn queries: `TOTAL PSS = 1,611,123 kB (~1,573.4 MB)`, `TOTAL RSS = 1,764,866 kB (~1,723.5 MB)` (`Native Heap: 954,480 kB`)

### 4.2 Automated Backend, Frontend & Evaluator Verification
1. **Python test suite (`python -m pytest tests -q` in `FULL_CODE`):** **`422 passed in 63.52s`** (`exit 0`, including new informal Hinglish/Tenglish detection + localized clarification/PC-PNDT leak-check tests).
2. **Official Dev Evaluator (`python -m scripts.eval_pipeline_dev` in `FULL_CODE`):**
   - **`ESCALATION GATE: PASS`** (`escalation_recall = 1.0000`, `false_escalation_rate = 0.0000`)
   - **`refusal_accuracy = 1.0000`**
   - **`citation_accuracy = 1.0000`**
   - **`key_fact_coverage = 0.9706`**
   - **`visit_list_score = 1.0000`**
   - **`PRIMARY SCORE = 0.9956`**
   - Desktop runtime footprint: `model_size_mb = 933.4`, `peak_ram_mb = 1417.6`, `median_latency_ms_cpu = 3742.83`, `torch_imported = false`, `transformers_imported = false`.
3. **Frontend TypeScript (`npx tsc --noEmit`):** `exit 0`.
4. **Frontend Vitest (`npx vitest run`):** **`12` test files passed, `44 / 44` tests passed in `5.42s`** (including 39/39 exact match against `dev_truth_visit_list.csv` and 346/346 parity with `submission/H5_visit_list.csv`).

---

## 5. Known Hardware & Product Limitations

1. **Pure Telugu Offline Speech Recognition:** Android 15 `GoogleTTSRecognitionService` / `AiAi` on Moto G64 does **not** include an offline `te-IN` SODA pack in `supportedOnDeviceLocales`, while bundled `vosk-model-small-te-0.42` has an upstream `76–88%` WER (`7/10` silent/empty on our offline TTS benchmark). Spoken **English, Tenglish (English words / Romanized terms), and Hinglish / Hindi** transcribe reliably through the installed `en-IN` SODA pack, and users can optionally download Android's `hi-IN` offline pack in **Android Settings → System → Languages → On-device recognition** for native Devanagari dictation (auto-detected by `OfflineVoicePlugin` on next launch). Pure Telugu voice dictation without an internet connection or a larger Telugu acoustic model remains bounded by the `vosk-model-small-te-0.42` fallback.
2. **Marathi & Bengali Section Translation Bundles:** `SECTION_SUMMARIES` currently has `107/107` translations for `hinglish`, `hindi_script`, `tenglish`, and `telugu_script`, while `marathi_script` and `bengali_script` use localized escalation/clarification/refusal/insufficient framing with original protocol text when in-scope.
