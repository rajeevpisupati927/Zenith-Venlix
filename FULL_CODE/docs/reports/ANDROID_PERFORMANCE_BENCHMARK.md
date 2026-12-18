# MedShield Android Performance & Footprint Benchmark

**Status:** Instrumentation & ADB harness ready; **physical Android device measurements NOT YET COLLECTED** (`adb devices -l` reported zero connected devices).
Per project rules, Windows desktop benchmarks are **never** substituted into Android metrics, and `submission/H5_footprint.json` remains unmodified until genuine physical-device numbers are measured.

---

## 1. Application & Bundled Offline Artifact Footprint (Observed on Disk)

- **Android Package Name (`applicationId`):** `org.chandrapuri.swasthyasaathi`
- **Debug APK Path:** `FULL_CODE/frontend/android/app/build/outputs/apk/debug/app-debug.apk`
  - **Size:** Built via `assembleDebug` (~`1.08 GiB`; run `Get-Item` for exact latest build bytes)
- **Instrumentation Test APK:** `FULL_CODE/frontend/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk`
- **Target Native ABI:** `arm64-v8a` (`minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37`)

| Bundled Asset / Native Lib | Path (under `android/app/src/main/`) | Size on Disk |
|---|---|---|
| Qwen2.5-0.5B Instruct (Q4_K_M GGUF) | `assets/ai/qwen2.5-0.5b-instruct-q4_k_m.gguf` | `468.64 MiB` |
| Multilingual E5-Small (float32 ONNX) | `assets/ai/model.onnx` | `448.48 MiB` |
| E5 Unigram Vocabulary | `assets/ai/e5_vocab.bin` | `3.89 MiB` |
| Prebuilt FAISS Vector Index (`107 × 384`) | `assets/ai/faiss_vectors.bin` | `0.16 MiB` |
| Protocol Leaf Sections (`107` sections) | `assets/ai/sections.json` | `0.13 MiB` |
| Rules & Multilingual Bundle | `assets/ai/ai_rules_bundle.json` | `0.19 MiB` |
| **Total Bundled AI Model & Index Assets** | `assets/ai/*` | **`921.49 MiB`** |
| Telugu Vosk Speech Model (`vosk-model-small-te-0.42`) | `assets/vosk-model-small-te/*` | **`121.91 MiB`** |
| Native llama.cpp JNI Shared Library | `jniLibs/arm64-v8a/libswasthya_llama.so` | **`6.87 MiB`** |
| Offline Register Data Package | `assets/public/offline/data_package.v1.json` | **`1.44 MiB`** |

---

## 2. Benchmark Instrumentation & Measurement Methodology

### Native Telemetry Implemented
1. **`SwasthyaAiEngine.java` (`SwasthyaPerf` logcat tag + `metadata.perf`):**
   - Reads Linux kernel `/proc/self/status` (`VmRSS` resident memory and `VmHWM` high-water-mark peak RSS in MiB) and `android.os.Process.getElapsedCpuTime()` (cumulative CPU ms consumed by the app process).
   - Separately times `cold_unpack` vs `warm_cached` initialization (`unpack_ms`, `e5_load_ms`, `retriever_load_ms`, `llama_load_ms`, `total_init_ms`) and per-query phases (`retrieval_ms`, `answer_ms`, `total_ms`, `cpu_ms`, `rss_mb`, `peak_hwm_mb`) without logging patient or query text.
2. **`OfflineVoicePlugin.java` (`SwasthyaPerf` logcat tag + `getCapabilities` / `voiceResult`):**
   - Logs `SWASTHYA_PERF_VOICE_INIT` (`model_load_ms` for Telugu Vosk `StorageService.unpack` + model load) and `SWASTHYA_PERF_VOICE_START` (`mic_init_ms` + `model_load_ms` for `AudioRecord` & Kaldi `Recognizer`).
3. **Android Instrumentation Runner (`SwasthyaAiBenchmarkTest.java`):**
   - Exercises the genuine on-device `SwasthyaAiEngine` sequentially on:
     1. Cold initialization (clears `filesDir/swasthya_ai/`, unpacks models, loads ONNX + FAISS + GGUF)
     2. Warm initialization (re-opens cached assets in `filesDir/swasthya_ai/`)
     3. 1 unmeasured warmup inference pass
     4. **10 representative protocol questions** (ANC, IMM, HBNC, NUT, NCD, CHD, VIS, Hinglish/Tenglish/English, emergency escalation, and out-of-scope refusal)
4. **ADB Automation (`FULL_CODE/scripts/benchmark_android.ps1`):**
   - Records `ro.product.model`, `ro.build.version.release`, `ro.product.cpu.abi`, `/proc/meminfo` (`MemTotal`, `MemAvailable`), Airplane Mode setting, `dumpsys meminfo org.chandrapuri.swasthyasaathi` (`TOTAL PSS`, `TOTAL RSS`, `Native Heap PSS`), and full JSON telemetry to `debug_outputs/android_benchmark_raw.json`.

---

## 3. Target Physical Device Results (Pending Hardware Connection)

| Metric | Result | Source |
|---|---|---|
| Phone Model & Android Version | **NOT MEASURED** (no ADB device connected) | `adb shell getprop` |
| Physical RAM (`MemTotal` / `MemAvailable`) | **NOT MEASURED** | `/proc/meminfo` |
| Installed Storage Footprint | **NOT MEASURED** | `dumpsys package` / device settings |
| App Idle RAM (`TOTAL PSS` / `TOTAL RSS`) | **NOT MEASURED** | `dumpsys meminfo` |
| Peak RAM During AI Init (`VmHWM` / `TOTAL RSS`) | **NOT MEASURED** | `SWASTHYA_PERF_INIT` + `dumpsys meminfo` |
| AI Inference RAM (`TOTAL PSS` / `VmRSS`) | **NOT MEASURED** | `SWASTHYA_PERF_ASK` + `dumpsys meminfo` |
| Process CPU Time During 10-Query Batch | **NOT MEASURED** | `Process.getElapsedCpuTime()` |
| Cold Model Init Time (`cold_unpack`) | **NOT MEASURED** | `SWASTHYA_PERF_INIT` |
| Warm Model Init Time (`warm_cached`) | **NOT MEASURED** | `SWASTHYA_PERF_INIT` |
| Median AI Inference Latency (10 questions) | **NOT MEASURED** | `SwasthyaAiBenchmarkTest` |
| Worst-Case AI Inference Latency (10 questions) | **NOT MEASURED** | `SwasthyaAiBenchmarkTest` |
| Telugu Vosk Model Load & Mic Startup Time | **NOT MEASURED** | `SWASTHYA_PERF_VOICE_*` |

### Individual Question Benchmark Slots (10 Representative Questions)

1. `"3rd ANC kab hota hai?"` — *Pending device run*
2. `"What is checked at an ANC check-up?"` — *Pending device run*
3. `"ANC checkup lo BP mariyu Hb enduku check chestaru?"` — *Pending device run*
4. `"How much ORS after each loose stool for a 1 year old child?"` — *Pending device run*
5. `"Child 14 weeks due vaccines?"` — *Pending device run*
6. `"When are HBNC home visits done after institutional delivery?"` — *Pending device run*
7. `"MUAC below 11.5 cm child has oedema on both feet?"` — *Pending device run*
8. `"garbhini ko raktasravam ho raha hai kya karein?"` — *Pending device run*
9. `"Amoxicillin dose for 3 year old child?"` — *Pending device run*
10. `"BP 145/92 in NCD patient follow up?"` — *Pending device run*

---

## 4. Analytical Suitability Observation for Low-End Android Devices

Without substituting runtime guesses for real RAM/latency measurements, on-disk asset sizes already establish an important storage/memory constraint that must be measured on target hardware before claiming low-end device suitability:
- Total bundled AI + Voice assets exceed `1.04 GiB` (`921.49 MiB` AI + `121.91 MiB` Vosk), plus cold asset unpacking extracts ~`921 MiB` of AI assets and ~`122 MiB` of Vosk assets into internal app storage (`filesDir`), requiring `> 2.2 GB` combined APK + unpacked internal storage.
- `model.onnx` (`448.48 MiB`, float32 E5) + `qwen2.5-0.5b-instruct-q4_k_m.gguf` (`468.64 MiB`) + `vosk-model-small-te` (`121.91 MiB`) loaded simultaneously require sufficient physical RAM on the target device (low-end `2–3 GB` RAM phones may experience OS LMK memory pressure and must be verified with `benchmark_android.ps1` on actual hardware).

---

## 5. Exact Commands to Collect Physical Device Benchmarks

Connect an `arm64-v8a` Android phone over USB (enable **Developer Options -> USB Debugging**, tap **Allow USB debugging**, and enable **Airplane Mode**), then run:

```powershell
# 1. Verify ADB sees the phone
adb devices -l

# 2. Install debug APK and instrumentation benchmark APK
Set-Location C:\Users\VIDWAN\Documents\Zenith-venlix\FULL_CODE\frontend\android
adb install -r app\build\outputs\apk\debug\app-debug.apk
adb install -r app\build\outputs\apk\androidTest\debug\app-debug-androidTest.apk

# 3. Run repeatable offline benchmark (writes ../debug_outputs/android_benchmark_raw.json)
Set-Location C:\Users\VIDWAN\Documents\Zenith-venlix\FULL_CODE
powershell -ExecutionPolicy Bypass -File scripts\benchmark_android.ps1
```
