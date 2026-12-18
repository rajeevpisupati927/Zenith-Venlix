# Offline Telugu Voice Benchmark & Evaluation Protocol

Model packaged in APK: `vosk-model-small-te-0.42` (bundled under `assets/vosk-model-small-te`).

## 1. Known Official Model Baseline (From `assets/vosk-model-small-te/README`)
- FLEURS Telugu (`test_fleurs`): **%WER 87.90** (`7053 / 8024` — `23 ins`, `6807 del`, `223 sub`)
- NewsOnAir Telugu (`test_newsonair`): **%WER 76.05** (`18433 / 24238` — `2159 ins`, `5571 del`, `10703 sub`)
- Acoustic/LM constraints:
  - Predominantly Telugu vocabulary graph (`Gr.fst` + `HCLr.fst`); English clinical acronyms (`ANC`, `HBNC`, `MUAC`, `BP`, `ORS`) and code-switched Telugu-English words (`hospital`, `tablet`, `check-up`) have high out-of-vocabulary substitution/deletion rates unless pronounced in Telugu or typed/edited in the review box.
  - Because official WER is high (`76%–88%`), **never auto-save or auto-send transcripts**; manual review & editing via `VoiceReviewPanel` is mandatory.

## 2. Repeatable 8-Category On-Device Test Set

Record exact spoken reference prompts on a physical Android phone in **Airplane Mode** and compute WER via `computeWordErrorRate(reference, hypothesis)`:

| # | Category | Sample Spoken Prompt | Expected Key Semantics | Observed Device WER / Latency |
|---|---|---|---|---|
| 1 | Slow Telugu speech | `గర్భిణి మహిళకు రక్త పరీక్ష చేయాలి` | Pregnancy blood test needed | Pending physical device run |
| 2 | Normal conversational Telugu | `మూడవ ఏఎన్‌సీ తనిఖీ ఎప్పుడు చేయాలి` | 3rd ANC schedule question | Pending physical device run |
| 3 | Fast Telugu speech | `పిల్లవాడికి జ్వరం మరియు దగ్గు మూడు రోజులుగా ఉంది` | Child fever & cough 3 days | Pending physical device run |
| 4 | Low-volume speech | `రక్తపోటు తనిఖీ చేసి మందులు ఇచ్చాము` | BP checked & medicines given | Pending physical device run |
| 5 | Longer multi-pause sentence | `తల్లికి తలనొప్పి కళ్ళు తిరగడం లేదు కానీ కాళ్ళ వాపు కొద్దిగా ఉంది` | Negative danger + mild swelling | Pending physical device run |
| 6 | Telugu + English medical terms | `గర్భిణికి ANC 3rd visit మరియు BP check-up అయింది` | ANC + BP + visit preserved | Pending physical device run |
| 7 | Telugu-English mixed (Tenglish) | `పాపకు ORS మరియు Zinc మాత్రలు ఇవ్వాలా` | ORS + Zinc dosing query | Pending physical device run |
| 8 | Numbers & dates | `ఈ నెల ఇరవై ఆరవ తేదీన 140 బై 90 వచ్చింది` | Date & BP 140/90 reading | Pending physical device run |

## 3. Capture Diagnostics Emitted by `OfflineVoicePlugin`
- `modelLoadMs`: Time for `StorageService.unpack` + native Vosk `Model` load (runs in background at app startup `load()`).
- `micInitMs`: Time from `startListening()` call to `AudioRecord` recording active state (`50 ms` chunk reads, `~400 ms` ring buffer).
- `firstPartialMs`: Time from recording start to first `voicePartial` emission.
- `stopFlushMs`: Time from `stopListening()` tap to `Recognizer.getFinalResult()` completion and UI `review` transition.
