# MedShield — Final Multilingual Voice Accuracy, TTS Listen Fix & Strict Input-Language Response Report

**Branch:** `feat/android-native-ai-and-sqlite-repair` (local workspace only; no Git commits or pushes performed)  
**Target Physical Device:** Motorola Moto G64 5G (`ZA222MJZQZ`, Android 15 / API 35, `org.chandrapuri.swasthyasaathi`)  
**Updated APK Verified on Hardware:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`  
- Exact size: `1,206,870,844` bytes  
- Host & on-device `/data/app/.../base.apk` SHA-256 (verified identical): `D28E55BE4944E9BF214F94CEA89B51DED88618E9FA8178F203818579A60DF5C6`  

Also see prior baseline report: [MEDSHIELD_VOICE_AND_LANGUAGE_REPAIR_REPORT.md](file:///c:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/docs/MEDSHIELD_VOICE_AND_LANGUAGE_REPAIR_REPORT.md).

---

## 1. Root Causes Resolved

### 1.1 Assistant "Listen" Voice Reading Unintelligibly Fast (`6x` Speed / `4x` Pitch)
- **Root Cause Found on Hardware:** Querying Moto G64 secure settings via ADB revealed:
  - `tts_default_rate = 600` (`6.0x` normal speed; normal is `100` / `1.0f`)
  - `tts_default_pitch = 400` (`4.0x` pitch; normal is `100` / `1.0f`)
  Because `OfflineVoicePlugin.speak()` did not explicitly set speech rate, pitch, offline embedded voice preference, or symbol normalization, Android `TextToSpeech` inherited `6.0x` playback speed and `4.0x` high pitch while reading raw markdown (`**`), operators (`>=`, `<=`), and citations verbatim.
- **Fix Implemented (`OfflineVoicePlugin.java`, `AIAssistantPage.tsx`, `offlineVoiceService.ts`):**
  - Enforced `tts.setPitch(1.0f)` and `tts.setSpeechRate(0.92f)` inside `OfflineVoicePlugin.applyOfflineTtsSettingsAndVoice()` without modifying global system settings.
  - Added local offline embedded `Voice` selection (`!voice.isNetworkConnectionRequired()`) matching the target locale (`te-IN` for Telugu script, `hi-IN` for Devanagari, `en-IN` for English/Hinglish/Tenglish — passed from `AIAssistantPage.tsx` via `msg.metadata?.detected_language`).
  - Added `formatForNaturalSpeech()` in Java and matching cleanup in `offlineVoiceService.ts` (`utter.rate = 0.92; utter.pitch = 1.0;` for browser fallback) to strip `**`/`__`/`\`` and expand `>=`, `<=`, `°C`, `°F`, `/min`, `g/dL`, `mg/dL`, and semicolons/newlines into natural spoken pauses.

### 1.2 Offline Voice Recognition Lifecycle & Dropped Words
- **Changes Implemented (`OfflineVoicePlugin.java`):**
  - Extended `FINAL_RESULT_FALLBACK_MS` from `1500L` to `2500L` so late final hypotheses (`onResults`) from Android on-device `SpeechRecognizer` (`createOnDeviceSpeechRecognizer`, `EXTRA_PREFER_OFFLINE = true`) are not truncated when the user taps Stop.
  - Added `400 ms` trailing zero-PCM silence flush (`8 x 800` samples) into `Recognizer.acceptWaveForm()` before `recognizer.getFinalResult()` in the bundled Vosk fallback worker so final words clear Kaldi's lookahead buffer cleanly.
  - Kept the `1500 ms` offline `checkRecognitionSupport` timeout guard and `SharedPreferences` cache so Airplane Mode cold launches never stall waiting for network language-pack sync.

### 1.3 Strict Same-Input-Language Response (Tenglish / Hinglish Gaps)
- **Root Causes Found by Auditing Real Tenglish Phrases & Organizer Datasets:**
  1. Unambiguous everyday Tenglish verbs/nouns (`avtundi`, `cheyala`, `edustondi`, `ivvacha`, `veskovali`, `-tundi`/`-tondi`/`-tunnayi`/`-kovali`/`-eyali` stems, and dative `X ki <symptom>` like `"baby ki fever"`, `"pregnant lady ki bleeding avtundi"`) were missing from `_TENGLISH_WORDS_RE`, causing Tenglish queries to fall into `hinglish` (due to shared `ki`) or `english`.
  2. Conversely, bare `"chala"` in `_TENGLISH_WORDS_RE` falsely tagged Hinglish `Q-GZH04MX7` (`"...maayke chala gaya tha..."`) in `data/questions_dev.csv` as `tenglish`.
  3. Tenglish clinical glossing (`FULL_CODE/ai/glossary.py`) lacked `"raktham takkuva"` (`anaemia`), `"dastulu"` (`diarrhoea`), `"rommu lopaliki"` (`chest indrawing`), `"jalubu"`, `"neerasam"`, causing `"talli ki raktham takkuva undi"` to retrieve `NCD-2.3` (low sugar) instead of `ANC-3.1` (Hb cut-offs).
  4. Multi-turn follow-up questions with neutral fragments (e.g., `"102 temperature"` after a Tenglish turn) lost conversation language context.
- **Fixes Implemented across Python & Android Java (`api/multilingual.py`, `api/ai_routes.py`, `ai/glossary.py`, `MultilingualHelper.java`, `SwasthyaAiEngine.java`, `SwasthyaAiPlugin.java`, `useAI.ts`, `domain.ts`, `rules_bundle.json`, `ai_rules_bundle.json`):**
  - Replaced ambiguous bare `chala` with `chaala` + Telugu collocations (`chala ekkuva`, etc.); `Q-GZH04MX7` now classifies correctly as `hinglish` (`40/40` Hinglish across `dev_truth`, zero regressions).
  - Added productive Tenglish verb/noun coverage (`avtundi`, `cheyala`, `edustondi`, `povatledu`, `nelala`, `chesanu`, `-tundi`/`-tondi`/`-tunnayi`/`-kovali`/`-eyali`) plus conflict-safe `X ki <symptom>` disambiguation (`"baby ki 102 degree fever hai"` -> `hinglish`; `"baby ki fever"` -> `tenglish`).
  - Added missing Tenglish clinical cues in `INDIC_SAFETY_CONCEPTS` (leaving English `GLOSSARY` untouched so `evaluate.py` stays bit-for-bit identical).
  - Added optional `preferred_language` continuity for neutral short follow-ups without ever overriding explicit English/Hindi/Telugu/Hinglish/Tenglish grammar.

---

## 2. Offline Voice Architecture & Model Evaluation

| Engine / Candidate | Bundle / Install Status | Android ARM64 Footprint & Latency | Measured / Verified Accuracy | Selection Decision |
|---|---|---|---|---|
| **Android `SpeechRecognizer` (`createOnDeviceSpeechRecognizer`, SODA v3056)** | Pre-installed `en-IN` pack on Moto G64 (`~113.8 MB` OS pack); `hi-IN` user-downloadable; `te-IN` **not offered** by Android 15 `GoogleTTSRecognitionService` | `0 MB` added to APK; median benchmark latency `5.5–6.2 s` (includes `2.3 s` padding + clip) | `0.3638` English WER (`10/10`), `0.3881` Hinglish WER (`10/10`), `10/10` Hindi TTS -> Romanized Hinglish | **Primary engine** (when on-device packs are verified/cached offline; multi-locale API 34+ enabled when `hi-IN` pack exists). Never falls back to cloud `createSpeechRecognizer()`. |
| **Vosk (`vosk-model-small-te-0.42`)** | Bundled in APK (`assets/vosk-model-small-te`, `121.95 MB`) | Init `1,334 ms` (warmup log `2,426–3,055 ms`), `libvosk.so` ARM64 | Upstream `README`: `87.90%` WER FLEURS (`6,807/8,024` deletions), `76.05%` NewsOnAir; Device TTS benchmark: `0.9298` WER (`4/10` non-empty) | **Retained fallback** only when Android on-device recognizer is absent/unsupported, now with 400 ms trailing-silence decoder flush. **Not** accurate for continuous Telugu dictation. |
| **Sherpa-ONNX `indicconformer-te-ctc-edge` (int8) / Whisper-Telugu-Tiny (evaluated upstream)** | Not bundled in repo/APK | ~`60–150+ MB` ONNX + native `.so` (~`1.207 GB` APK already near Android transfer limits) | Upstream HuggingFace benchmarks: ~`25.9–27.3%` RESPIN Telugu WER (IndicConformer edge), ~`17.15%` FLEURS Telugu WER (Whisper Telugu Tiny) | **Recommended future model upgrade** if native Telugu script offline dictation is prioritized over APK size. Not downloaded per strict repository asset rules. |

---

## 3. Verification Results (Observed After Final Code Edits)

### 3.1 TTS "Listen" Speed & Pitch Verification on Moto G64 (Airplane Mode)
Ran `VoiceAccuracyBenchmarkTest#verifyTtsSpeechRateAndVoiceSelection` on Moto G64 (`ZA222MJZQZ`) speaking a 17-word Tenglish + English clinical sentence via `android.speech.tts.TextToSpeech`:
- Unconfigured phone defaults (`tts_default_rate=600`, `tts_default_pitch=400`): **`2,365.0 ms`** (`~431 WPM`, chipmunk speed)
- With Listen fix (`rate=0.92f`, `pitch=1.0f`): **`9,811.7 ms`** (`~104 WPM`, **`4.15x` clearer/slower**)
- Verified offline voices present on Moto G64 (`!isNetworkConnectionRequired()`): **`36` local voices** covering `en-IN`, `hi-IN`, `te-IN`, `en-GB`, `en-US`, `en-AU`, `en-NG`.
- Live WebView UI plugin call (`OfflineVoice.speak` -> 600 ms -> `OfflineVoice.stopSpeaking`) in Airplane Mode succeeded: `{"speak": {"started": true, "utteranceId": "ss-tts-122753826", "locale": "en-IN"}, "stop": {"stopped": true}}`.

### 3.2 Controlled 50-Sentence Offline Device-TTS Benchmark (Moto G64, Airplane Mode)
Ran `VoiceAccuracyBenchmarkTest#benchmarkOfflineVoice30Sentences` (`Time: 343.727s`, `vosk_init_ms = 1,334`, `VmRSS = 1,728.9 MB`, `VmHWM = 1,850.8 MB` during simultaneous TTS + Vosk + SODA instrumentation). **Method distinction:** Synthesized via on-device Android TTS -> resampled to `16 kHz` mono PCM -> fed offline to both engines (NOT live human vocal recordings):

| Group (`n = 10` each) | Vosk Non-Empty | Vosk Mean WER | Android On-Device Non-Empty | Android On-Device Mean WER | Android Median Latency | Key Observation |
|---|---|---|---|---|---|---|
| **English** | `6 / 10` | `1.0000` | **`10 / 10`** | **`0.3638`** | `6,016.0 ms` | Acronyms/fast TTS tokens (`ANC` -> `uncheck`, `ORS` -> `who is`) caused most substitutions; `en_07` was `0.0000` exact. |
| **Hinglish (Roman)** | `1 / 10` | `1.0000` | **`10 / 10`** | **`0.3881`** | `5,496.0 ms` | Transcribed usable Hinglish sentences (`hg_01` `0.2857`, `hg_02` `0.1429`, `hg_04` `0.1667`, `hg_10` `0.1250`: `"sugar patient ko Chakkar aur Pasina a Raha"`). |
| **Hindi (Devanagari TTS)** | `3 / 10` | `1.0000` | **`10 / 10`** | `1.0000` (script mismatch vs Devanagari ref) | `5,771.5 ms` | SODA `en-IN` outputs accurate Romanized Hinglish (`"bacche ko bukhar hai kya karna chahie"`, `"navjaat Shishu dudh Nahin Pi raha hai"`), which triggers Hinglish detection cleanly. |
| **Tenglish (TTS via `en-IN`)** | `3 / 10` | `1.0000` | **`10 / 10`** | `0.8814` | `5,782.5 ms` | Android `en-IN` TTS mispronounces Telugu phonetics, reducing synthetic-TTS recognition clarity (`"newborn baby fast breathing"` `0.20`). |
| **Telugu (Native TTS)** | `4 / 10` | `0.9298` | `8 / 10` | `1.0000` | `6,146.5 ms` | Android `te-IN` offline pack absent; bundled Vosk recovered short snippets on `3/10` slow clips (`'వెంటనే ఆస్పత్రికి'`, `'నిమిషాలు వేచి'`, `'మీ వైద్యుడిని సంప్రదించి'`). |

### 3.3 Live Human Microphone Testing Status — **BLOCKED / PENDING USER INTERACTION**
- Headless ADB automation over USB cannot generate live human speech across 50 spoken sentences (10 Telugu, 10 English, 10 Hindi, 10 Hinglish, 10 Tenglish) into the hardware microphone, so **TASK 5's 50 live human microphone recordings remain PENDING/BLOCKED for user execution on Moto G64**.
- Prior real mic activations captured on Moto G64 in logcat confirmed `SodaSpeechRecognizer` (`en-IN_v3056`) live `voicePartial` streaming and end-of-speech delivery (including `"Abhay ki 105 fever undi"`), and manual Listen audio clarity + 50-sentence human mic tests can now be tested directly in Airplane Mode on the installed APK.

### 3.4 Moto G64 WebView Strict Input-Language Verification (Airplane Mode, Post-Final-Build)
Executed all `22` queries against native `SwasthyaAi.ask()` inside Airplane Mode (`airplane_mode_on = 1`, restored to `0`) with **`totalSelectCount = 0`** and **`voiceLanguageDropdownCount = 0`** (`TOTAL PSS = 1,612,625 kB`, `TOTAL RSS = 1,715,095 kB`):
- **`22 / 22` matched expected response language (`100%`)**, including all previously failing Tenglish cases:
  - `"Baby ki fever undi em cheyali?"` -> `tenglish` (`CHD-2.1`, `ESC-4.3`)
  - `"Abhay ki 105 fever undi"` -> `tenglish` (`ESC-2.4` immediate hospital escalation)
  - `"pregnant lady ki bleeding avtundi"` -> `tenglish` (`ESC-2.1` immediate hospital escalation)
  - `"blood test cheyala"` -> `tenglish` (`NUT-2.2`, `NUT-2.1`)
  - `"papa edustondi"` -> `tenglish` (`SCP-1.3`, `SCP-1.2` localized insufficient info)
  - `"talli ki raktham takkuva undi"` -> `tenglish` (`ANC-3.1`, `ANC-1.4` Hb cut-offs)
  - `"pillavadiki dastulu avtunnayi"` -> `tenglish` (`CHD-1.2`, `CHD-1.6` ORS dosing)
  - `"baby ki fever"` -> `tenglish` (`CHD-2.1`, `ESC-4.3`)
  - `"baby ki 102 degree fever hai"` -> `hinglish` (`ESC-2.4` escalation)
  - `"102 temperature"` with `preferred_language='tenglish'` -> `tenglish` (`ESC-3.2`, `ESC-4.3`)
  - `"What is normal blood pressure?"` with `preferred_language='tenglish'` -> `english` (`ANC-4.2`, `ANC-1.4`)

### 3.5 Full Build, Evaluator & Test Suite Results
| Check | Command / Target | Result |
|---|---|---|
| **Python Tests** | `python -m pytest tests -q` (`FULL_CODE`) | **430 passed in 80.66s** (`exit 0`) |
| **Official HC-05 Dev Evaluator** | `python -m scripts.eval_pipeline_dev` (`FULL_CODE`) | **`PRIMARY SCORE = 0.9956`**, **`ESCALATION GATE: PASS`** (`escalation_recall=1.0000`, `false_escalation_rate=0.0000`, `refusal_accuracy=1.0000`, `citation_accuracy=1.0000`, `key_fact_coverage=0.9706`, `visit_list_score=1.0000`) |
| **TypeScript + Vitest + Vite Build** | `npx tsc --noEmit`, `npx vitest run`, `npm run build` | **0 TS errors**, **44 / 44 Vitest tests passed** (`12` files, `14.89s`), `vite build` succeeded |
| **Capacitor + Gradle + `adb install -r`** | `npx cap sync android`, `assembleDebug`, `install -r` | Built & installed cleanly (`D28E55BE4944E9BF214F94CEA89B51DED88618E9FA8178F203818579A60DF5C6`, host == device `base.apk`) |

---

## 4. Final Acceptance Checklist

1. **Manual voice language dropdown removed:** **PASS** (zero `<select>` dropdowns in UI/DOM).
2. **Assistant Listen TTS speed/clarity repaired:** **PASS** (rate `0.92f` + pitch `1.0f` verified `4.15x` slower/clearer on Moto G64 against device's `600` speed setting).
3. **Automatic & strict input-language replies (incl. Tenglish & Hinglish):** **PASS** (`22/22` Moto G64 Airplane Mode + Python `430 passed` + dataset sweep).
4. **Python & Android parity + HC-05 clinical safety:** **PASS** (`0.9956` dev score, `1.0` escalation recall, `0.0` false escalation).
5. **Offline voice recognition accuracy & live human microphone 50-sentence test:** **PARTIAL / BLOCKED** — `en-IN` SODA achieves strong offline English/Hinglish recognition and zero-internet execution, while native-script Telugu ASR remains bounded offline because Android 15 omits `te-IN` on-device packs and bundled `vosk-model-small-te-0.42` has `87.9–92.98%` WER; live human voice recording (`50` sentences) requires physical speaker input on the phone.
