# Offline Integration Handoff (`FULL_CODE/docs/OFFLINE_INTEGRATION_HANDOFF.md`)

This document captures the phone-only offline integration boundary between **Vidwan**, **Rajeev**, and **Akhil**.

---

## 1. Vidwan ↔ Rajeev Integration (Implemented)

- **Shared SQLite Driver & Schema:**
  - `FULL_CODE/frontend/src/storage/schema.ts` & `sqliteDriver.ts` (`@capacitor-community/sqlite` on Android, `sql.js` in automated tests).
- **Offline Data Package Pipeline:**
  - `FULL_CODE/scripts/build_offline_package.py` generates `FULL_CODE/frontend/public/offline/data_package.v1.json` (git-ignored) from `data/` without any credentials.
  - `dataPackageImporter.ts` executes the TypeScript VIS engine (`src/data_engine/*`) on import, validates integrity, and materializes SQLite tables.
- **Persistent Field Actions:**
  - `VisitListPage.tsx` and `HouseholdDetailsPage.tsx` call `dataService.completeVisit(...)` with duplicate protection and update `OverviewPage.tsx` completed counts.
  - `AlertsPage.tsx` persists status changes via `dataService.updateAlertStatus(...)`.
- **Offline Auth:**
  - `OfflineSqliteAuthAdapter` validates against `asha` + `asha_credentials` using WebCrypto `PBKDF2-SHA256` and `@capacitor/preferences` for force-stop/reboot session persistence.
  - No hardcoded production credentials exist; workers activate their account on-device via **Activate / Reset Local Account** using their registered `asha_id` + `asha_name`.

---

## 2. Akhil Native AI Integration Boundary (PENDING Akhil)

**Interface file:** `FULL_CODE/frontend/src/services/ai/nativeAiPlugin.ts`  
**Adapter file:** `FULL_CODE/frontend/src/services/ai/aiAdapter.ts` (`NativePluginAIAdapter`)

### Required Capacitor Plugin Contract
Akhil must implement and register a native Android Capacitor plugin named **`SwasthyaAi`** implementing:

1. **`getHealth(): Promise<AIHealthOut>`**
   - Returns `{ status: 'ok', offline: true, model: '<model-name>', ... }`.
2. **`ask(request: NativeAIAskPayload): Promise<AIAskResponse>`**
   - Input (`NativeAIAskPayload`):
     - `question_text: string`
     - `member_id?: string`
     - `member_context?: MemberDetailOut` (provided automatically from `offlineDataService.getMemberContextForAI(member_id)` when `member_id` is supplied)
   - Output (`AIAskResponse`):
     - `question_id?: string`
     - `answer_text: string`
     - `cited_section_ids: string[]` (protocol leaf IDs e.g. `ANC-1.2`, `ESC-2.3`, `SCP-1.1`)
     - `escalate: boolean` (must be driven by hard-coded ESC danger-sign layer before LLM reasoning)
     - `refused: boolean` (out-of-scope refusal layer per SCP)
     - `latency_ms?: number`
     - `redirect_target?: string`
     - `metadata?: Record<string, unknown>`
3. **`getSection(options: { section_id: string }): Promise<ProtocolSectionOut>`**
   - Returns `{ section_id, title?, content, document? }` from on-device `data/protocols/*.md` assets.

### Current Behavior Until Integrated
- `Capacitor.isPluginAvailable('SwasthyaAi')` returns `false`.
- `NativePluginAIAdapter.getHealth()` returns `{ status: 'pending_native_ai', offline: true, ... }`.
- `NativePluginAIAdapter.askQuestion()` and `getSection()` return explicit `PENDING` errors rather than fabricating clinical answers.
- HTTP endpoints (`/v1/ask`, `/v1/sections/{id}`) are **not** used in `offline_sqlite` mode.
