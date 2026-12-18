# MedShield — Medicine Section + Floating Ask AI + Multilingual Support Implementation Report

**Date:** `2026-12-19`  
**Branch:** `feat/android-native-ai-and-sqlite-repair` (uncommitted working state; zero commits/pushes)

---

## 1. Files Changed

### Created
- [medicineReference.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/data_engine/medicineReference.ts) — Offline, protocol-backed Medicine Reference data module (`cough`, `cold`, `fever`, `diarrhoea`, `anc-supplements`, `vitamin-a`), English/Hinglish/Hindi localization with English fallback, and `localStorage` language persistence.
- [MedicinePage.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/MedicinePage.tsx) — Searchable Medicine Reference topic cards, top language selector (`English`, `Hinglish`, `Hindi`), and 13-part clinical detail screen.
- [FloatingAskAiButton.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/navigation/FloatingAskAiButton.tsx) — Single floating `"Ask AI"` launcher opening `/asha/assistant`.
- [lowRiskCases.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/data_engine/lowRiskCases.ts) — Static, offline protocol-backed Low Risk reference cases (`6` eligible `ANS` cases from `data/questions_dev.csv` + `data/dev_truth.jsonl`, zero hidden test data, zero LLM calls).
- [lowRiskCases.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/data_engine/__tests__/lowRiskCases.test.ts) — Unit tests verifying Low Risk clinical classification (`must_escalate: false`, `out_of_scope: false`), citations, safety note, and zero test-split leakage.
- [medicineReference.test.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/data_engine/__tests__/medicineReference.test.ts) — Unit tests for navigation slot replacement, daily-life medicine reference, and language persistence/fallback.

### Modified
- [roleRegistry.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/roleRegistry.ts) — Replaced bottom-nav slot 3 (`id: 'ai'`) with `Medicine` (`id: 'medicine'`, `path: '/asha/medicine'`, `iconKey: 'medicine'`); kept `More` at slot 5 (`id: 'more'`, `path: '/asha/more'`).
- [NavIcon.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/navigation/NavIcon.tsx) — Added `'medicine'` (`Pill` icon from `lucide-react`).
- [strings.ts](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/i18n/strings.ts) — Added `'nav.medicine': 'Medicine'`.
- [AshaRoutes.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/AshaRoutes.tsx) — Added `/asha/medicine` and `/asha/medicine/:topicId` routes while preserving `/asha/assistant`.
- [AppShell.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/components/navigation/AppShell.tsx) — Mounted `<FloatingAskAiButton hidden={isChatRoute || isKeyboardOpen} />`.
- [global.css](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/theme/global.css) — Added `.ss-ask-ai-fab` responsive positioning and increased mobile `.ss-content` bottom padding (`+76px`) to prevent scroll overlap.

---

## 2. Navigation Changes

- Bottom navigation order is now: `Overview` -> `Households` (`Houses`) -> `Medicine` -> `Alerts` -> `More`.
- `Medicine` occupies the exact 3rd slot previously occupied by `AI`.
- `More` remains in the 5th (rightmost) slot unchanged.
- Tapping `Ask AI` opens the existing `/asha/assistant` screen (`AIAssistantPage.tsx`), preserving all offline LLM inference, RAG, citations, danger-sign detection, and refusal logic.

---

## 3. Floating Ask AI Positioning Strategy

- Rendered once inside `AppShell.tsx` as `.ss-ask-ai-fab` (`position: fixed`, `z-index: 45`, above `.ss-bottom-nav` `z-index: 40`).
- On mobile (`max-width: 920px`):
  - `right: 12px` (aligned over the rightmost `More` navigation slot).
  - `bottom: calc(var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px) + 12px)` — anchored relative to `--bottom-nav-height` (`64px`) and Android `safe-area-inset-bottom` with a consistent `12px` vertical gap above the bottom navigation bar.
- Hidden automatically when `isKeyboardOpen` (`html.ss-kb-open`) or on `isChatRoute` (`/asha/assistant`) so it never covers the chat input or soft keyboard.

---

## 4. Visual Verification Evidence

Verified in headless Google Chrome (Playwright) against the live Vite app across two mobile viewports:

| Viewport | `Ask AI` Rect (`top..bottom`, `left..right`) | Bottom Nav Rect (`top..bottom`) | `More` Rect (`top..bottom`, `left..right`) | Vertical Gap Above Nav |
|---|---|---|---|---|
| `360x800` | `680..724`, `245..348` (`44px` tall) | `736..800` | `741..794`, `286..352` | **`12px`** (`736 - 724`) |
| `412x915` | `795..839`, `297..400` (`44px` tall) | `851..915` | `856..909`, `328..404` | **`12px`** (`851 - 839`) |

- Confirmed `navOrder`: `["Overview", "Houses", "Medicine", "Alerts", "More"]`.
- Confirmed `Ask AI` sits directly above `More`, completely outside `.ss-bottom-nav`, and hides on `/asha/assistant`.
- Confirmed Medicine cards (`6` topics), `English` default, immediate `Hinglish` / `Hindi` switching, `localStorage` persistence across page reload, `Diarrhoea` detail view, and `Fever` missing-dosage safety notice.

---

## 5. Medicine Data Sources & Clinical Safety Safeguards

- **Authoritative Sources (`data/protocols/*.md`):**
  - `Diarrhoea`: `CHD-1.1`..`CHD-1.6`, `ESC-5.3` (ORS 1 packet/1L, 50–100 ml / 100–200 ml; Zinc 20 mg tablet: 10 mg for 2–6 mo, 20 mg for 6 mo–5 yr for 14 days; contraindicated < 2 mo).
  - `Fever`: `CHD-2.1`..`CHD-2.3`, `ESC-4.3`, `ESC-5.1`, `ESC-5.4`, `SCP-1.2`.
  - `Cough`: `CHD-3.1`, `ESC-4.2`, `ESC-5.2`, `SCP-1.2`.
  - `Cold`: `CHD-3.1`, `ESC-4.2`, `ESC-5.2`, `SCP-1.2`.
  - `Antenatal Supplements`: `ANC-2.1`..`ANC-2.4` (Folic Acid 400 mcg, Red IFA 180+180 days, Calcium 500 mg + D3 250 IU twice daily, Albendazole 400 mg single dose).
  - `Vitamin A Supplementation`: `IMM-1` (1 lakh IU / 1 ml at 9 mo; 2 lakh IU / 2 ml at 16–18 mo to 5 yr).
- **Clinical Safety:**
  - `Cough`, `Cold`, and `Fever` have `hasProtocolDosage: false`, zero invented medicines/doses, and explicitly display: `"Dosage not specified in the available approved protocol. Refer to the authorized clinical protocol or supervising clinician."`
  - Medicine identifiers, numeric doses, units (`mg`, `ml`, `mcg`, `IU`), and section citations (`CHD-1.3`, etc.) are preserved accurately across all languages.

---

## 6. Language & Offline Behavior

- Language selector at the top of `MedicinePage.tsx` supports `English` (default), `Hinglish`, and `Hindi (हिन्दी)`.
- Saved under `medshield.medicine.lang.v1` in `localStorage` without affecting unrelated screens.
- Missing/blank translations fall back to English via `resolveLocalizedText()`.
- Zero network calls, zero online translation APIs, and zero external medicine APIs.

---

## 7. Tests Executed & Build Results

- `npx tsc --noEmit`: **0 errors**
- `npx vitest run`: **`21` test files passed, `82` tests passed** (including `medicineReference.test.ts` `4/4`)
- `npm run build`: **Succeeded (`1.21s`)**
- `npm run cap:sync` + `.\gradlew.bat assembleDebug --no-daemon`: **BUILD SUCCESSFUL (`45s`)**
- Updated APK: `C:\Users\VIDWAN\Documents\Zenith-venlix-final-hc05-build\app-debug.apk` (`1,206,875,689` bytes, SHA-256: `E22ABE19B4A48FB4955F5005717D6E9B7CDE4F3E4B18F22E6D9FCD6BF02F5AB1`)
- Protected baseline APK (`C:\Users\VIDWAN\Documents\Zenith-venlix-apk-backup-20261218\app-debug.apk`): **Untouched** (`0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`).

---

## 8. Known Limitations

- Physical Android device installation/testing of the newly built APK (`E22ABE19...`) is pending because no ADB device was attached during this session.
- Previously generated `teamID_H5.zip` (`40A85670...`) predates this Medicine Section enhancement; re-run snapshot packaging if you want this UI enhancement included in the submission ZIP.

---

## 9. Static Low Risk Section (Incremental Enhancement)

- **Location:** Inside [MedicinePage.tsx](file:///C:/Users/VIDWAN/Documents/Zenith-venlix/FULL_CODE/frontend/src/roles/asha/MedicinePage.tsx), placed directly below the Language selector and safety banner and above the daily-life Medicine topic cards.
- **Source Data Used:** Strictly `6` eligible `ANS` cases (`must_escalate: false`, `out_of_scope: false`) from `data/questions_dev.csv` + `data/dev_truth.jsonl` grounded in `data/protocols/*.md`:
  1. `Q-6B77SBTI` — Postnatal Mother Routine IFA Continuation (`ANC-2.2`, `HBNC-3.1`)
  2. `Q-79STG2U2` — Pregnancy Calcium Tablet Meal Timing (`ANC-2.3`)
  3. `Q-FUF3628J` — 4th ANC Check-up Routine Window (`ANC-1.2`)
  4. `Q-7TVYWY7F` — Child MUAC Screening Green Cut-off (`NUT-1.2`, `NUT-1.1`)
  5. `Q-HWS1GXOO` — Td-1 Mild Arm Soreness & Td-2 Schedule (`IMM-4.1`, `ANC-2.5`)
  6. `Q-RRHPLGQ5` — HBNC Schedule After Caesarean Delivery (`HBNC-1.1`)
- **Excluded Cases & Reasons:**
  - All `10` `ESC` (`must_escalate: true`) dev questions — excluded because danger signs are never Low Risk.
  - All `6` `OOS` (`out_of_scope: true`) dev questions — excluded because they are unsupported by approved protocols.
  - `2` `NB` (near-boundary) dev questions (`Q-4PW0EY31` ORS vomiting, `Q-FKH9A3G5` low birth weight 1.9 kg) — excluded because they require close boundary monitoring rather than generic low-risk classification.
  - All `200` `questions_test.csv` questions — strictly excluded (never accessed or used).
- **Static & Clinical Safety Guarantees:**
  - Zero AI/LLM calls and zero network calls; all 7 detail fields (case description, care instructions, precautions, monitoring, when to seek help, danger signs, protocol citation) are static offline entries.
  - Displays the required safety note: `"Low-risk guidance is for reference only. Reassess if symptoms worsen or danger signs appear."`
  - Supports `English`, `Hinglish`, and `Hindi` via the Medicine language selector with English fallback.
- **Verification Results:**
  - `npx tsc --noEmit`: `0` errors
  - `npx vitest run`: `22` files passed, `84` tests passed (including `lowRiskCases.test.ts` `3/3`)
  - `npm run build`: `947 ms`
  - `npm run cap:sync` + `.\gradlew.bat assembleDebug --no-daemon`: `BUILD SUCCESSFUL` (`40 s`)
