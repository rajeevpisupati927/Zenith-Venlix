# Swasthya Saathi — Frontend Integration Handoff (`FRONTEND_INTEGRATION_HANDOFF.md`)

**Frontend Location:** `FULL_CODE/frontend/`  
**Framework:** React 19 + TypeScript + Vite 8 (`http://127.0.0.1:3000`)  
**Confirmed Role:** `ASHA_WORKER`  
**Design System:** 5-color palette (`#03045E`, `#0077B6`, `#00B4D8`, `#90E0EF`, `#CAF0F8`) + neutral whites/greys with persistent Light, Dark, and System theme support.

---

## 1. Implemented Frontend Features

1. **Design System & Dual Themes (`src/theme/tokens.css`, `src/theme/global.css`, `src/theme/ThemeProvider.tsx`)**
   - Strict 5-color brand palette tokens with Light Mode, Dark Mode, and OS `prefers-color-scheme` detection.
   - User-selected preference persisted in `localStorage` (`swasthya_saathi_theme_pref`) and overrides system preference.
   - Hybrid glassmorphism + soft neumorphism surfaces optimized for low-end Android devices (`prefers-reduced-motion`, minimal blur).

2. **Authentication UI & Route Protection (`src/auth/`, `src/services/auth/`, `src/hooks/useAuth.tsx`)**
   - Complete Login screen with Swasthya Saathi branding, username/mobile input, password input with show/hide toggle, remember-me checkbox, forgot-password dialog, client-side validation, loading state, invalid-credentials error state, and network error state.
   - `ProtectedRoute` guard and `AccessPendingPage` for unrecognized or pending roles.
   - No user-selectable role picker on login; role is resolved strictly from the authenticated user session.

3. **Extensible Role Registry (`src/roles/roleRegistry.ts`)**
   - Configuration-based `ROLE_REGISTRY` decoupled from login/auth UI.
   - `ASHA_WORKER` is the only registered role.

4. **ASHA Worker Dashboard (`src/roles/asha/`)**
   - **Overview (`OverviewPage.tsx`):** Assigned households, pending visits, priority-1 visits, completed-visits placeholder (`—`, awaiting write endpoint), top scheduled visits, and health/escalation alerts summary.
   - **Visit List (`VisitListPage.tsx`):** Search across member/household/due item, filters for priority (`1 | 2 | 3`), status (`overdue | due_today | due_this_week`), and assigned village, summary counters, visit detail modal, loading skeleton, empty state, and error retry state.
   - **Households & Household Details (`HouseholdsPage.tsx`, `HouseholdDetailsPage.tsx`):** Searchable/filterable household list, reusable `/asha/households/:householdId` details view with household info, household members list, modal Member Health Profile (`MemberProfileOut`), and applicable household due items.
   - **AI Health Assistant (`AIAssistantPage.tsx`):** Responsive chat thread with distinct user/assistant message bubbles, local conversation history, loading indicator, error state, protocol citation modal, escalation banner rendering, and embedded refusal card rendering.
   - **Escalation Alerts & Refusal Cards (`AlertsPage.tsx`, `src/components/alerts/`):** Reusable `AlertCard` (severity, status, protocol section, member/village info, local UI acknowledge/refer actions) and flexible `RefusalCard` (out-of-scope redirect card).
   - **Profile & Settings (`ProfilePage.tsx`):** User session info, assigned role, Light/Dark/System theme selector, DEV-only data source switcher & health check tester, and sign-out action.

5. **Responsive Navigation (`src/components/navigation/`)**
   - Desktop sticky `Sidebar`, responsive `Header`, and mobile `BottomNavigation` (`<= 920px`).

---

## 2. Existing APIs Integrated (Contract-Ready)

Vidwan's Data Engine FastAPI router (`FULL_CODE/api/visit_routes.py`, served via `FULL_CODE/api/data_app.py` at `http://127.0.0.1:8001` with CORS configured for `http://localhost:3000` and `http://127.0.0.1:3000`) is integrated in `src/services/data/dataAdapter.ts` (`HttpDataAdapter`):

- `GET /v1/data/health` -> `getHealth()`
- `GET /v1/data/ashas` -> `getAshas()`
- `GET /v1/data/visit-list?asha_id=...&priority=...&status=...&village=...` -> `getVisitList()`
- `GET /v1/data/households?asha_id=...&village=...` -> `getHouseholds()`
- `GET /v1/data/households/{household_id}` -> `getHousehold()`
- `GET /v1/data/members/{member_id}` -> `getMember()`

**Important local repository note:** The `data/` directory is git-ignored and not present in this checkout, so `HttpDataAdapter` can only receive live responses once `data/` is populated and `uvicorn api.data_app:app --host 127.0.0.1 --port 8001` is running.

---

## 3. APIs Not Yet Available

1. **Akhil's AI/ML Service (`http://127.0.0.1:8000`) — Not Implemented in Repo**
   - `GET /v1/health`
   - `POST /v1/ask`
   - `GET /v1/sections/{id}`
   - `HttpAIAdapter` is implemented and ready in `src/services/ai/aiAdapter.ts`, but no AI backend exists in the repo yet.

2. **Authentication & User Profile Service — Contract Not Finalized**
   - No login, logout, token refresh, password recovery, or `/me` endpoints exist.

3. **Write / Persistence Endpoints — Not Implemented**
   - No endpoint exists to mark a visit as completed (`OverviewPage` shows `—` for completed visits).
   - No dedicated endpoint exists for persisting/updating escalation alert acknowledgements or referrals (`AlertsPage` tracks status changes locally in UI state only).

---

## 4. Development-Only Mock Functionality

All development fixtures and preview adapters are isolated and **strictly disabled in production builds (`!import.meta.env.DEV`)**:

- **Data Fixtures (`src/mocks/development/`):**
  - `ashaData.ts`, `visitData.ts`, `householdData.ts`, `alertsAndRefusalData.ts`
  - Consumed only by `DevMockDataAdapter` (`src/services/data/dataAdapter.ts`).
  - Clearly labelled in the UI via `Dev Fixtures` header badge and banner.
- **Auth UI Preview (`DevPreviewAuthAdapter` in `src/services/auth/authAdapter.ts`):**
  - Allows entering a local UI preview session as `ASHA_WORKER` (`ASHA-096P`) and simulating `INVALID_CREDENTIALS` or `NETWORK_ERROR` states without hardcoded user passwords.
- **AI UI Preview (`DevPreviewAIAdapter` in `src/services/ai/aiAdapter.ts`):**
  - Displays `[UI PREVIEW ONLY — AI BACKEND NOT CONNECTED]` responses and supports `[preview:escalation]` / `[preview:refusal]` UI layout checks without fabricating clinical medical advice.

In production builds (`npm run build` / `import.meta.env.PROD`), mock adapters are never selected and API failures surface real error/empty states rather than falling back to fake data.

---

## 5. Authentication Requirements Still Pending

Before replacing `PendingBackendAuthAdapter` with a production auth adapter, the backend team must confirm:

1. **Login Endpoint & Payload:** URL, HTTP method, credential field names (e.g., username/mobile + password), and error response codes for invalid credentials vs locked/inactive accounts.
2. **Session / Token Mechanism:** Whether authentication uses HTTP-only cookies or bearer JWTs (plus refresh endpoint/expiry contract if tokens are used).
3. **Authenticated User Profile & Role Claim:** Canonical user object returned on login / `/me` including `id`, `displayName`, `role` (`ASHA_WORKER`, etc.), and `ashaId` (to scope `/v1/data/visit-list?asha_id=...` and `/v1/data/households?asha_id=...`).
4. **Password Reset Flow:** Whether password reset is self-service via API or handled offline/administratively by Block/ANM supervisors.
5. **CORS & Auth Headers:** Update `FULL_CODE/api/data_app.py` `allow_headers` / `allow_methods` if Authorization headers or `POST` requests are added.

---

## 6. Expected Data Structures

All TypeScript interfaces live in `FULL_CODE/frontend/src/types/domain.ts` and match `FULL_CODE/api/visit_routes.py`:

- **Data Engine:** `DataHealthOut`, `AshaOut`, `AshaListOut`, `VisitItemOut`, `VisitListOut`, `HouseholdSummaryOut`, `HouseholdListOut`, `HouseholdMemberSummaryOut`, `HouseholdDetailOut`, `MemberProfileOut`, `MemberDetailOut`.
- **AI Service:** `AIHealthOut`, `AIAskRequest` (`{ question_text, member_id? }`), `AIAskResponse` (`{ question_id?, answer_text, cited_section_ids, escalate, refused, latency_ms?, redirect_target?, metadata? }`), `ProtocolSectionOut` (`{ section_id, title?, content, document? }`).
- **Auth & Roles:** `AuthUser` (`{ id, identifier, displayName, role, ashaId?, assignedVillages? }`), `AuthSession`, `LoginCredentials`.
- **Alerts & Refusals:** `EscalationAlertItem`, `RefusalCardData`.

---

## 7. Instructions for Replacing Mock Adapters with Real APIs

1. **Data Engine (Vidwan):**
   - Start Vidwan's API with `data/` populated:
     ```powershell
     Set-Location FULL_CODE
     python -m uvicorn api.data_app:app --host 127.0.0.1 --port 8001
     ```
   - In development, either switch to **"Use Live Backend APIs"** in `Profile & Settings` or set `VITE_DATA_SOURCE_MODE=live_api` in `FULL_CODE/frontend/.env.local`.
   - Production builds (`vite build`) automatically use `HttpDataAdapter` exclusively.

2. **AI/ML Service (Akhil):**
   - Ensure Akhil's FastAPI server exposes `GET /v1/health`, `POST /v1/ask`, and `GET /v1/sections/{id}` with CORS enabled for `http://127.0.0.1:3000` / `http://localhost:3000`.
   - Configure `VITE_AI_API_BASE_URL` (defaults to `http://127.0.0.1:8000`).
   - Switch Data/AI mode to `live_api` (automatic in production builds).

3. **Authentication:**
   - Implement a `RealBackendAuthAdapter` implementing `AuthAdapter` in `src/services/auth/authAdapter.ts`.
   - Wire it in `src/services/auth/authService.ts` instead of `PendingBackendAuthAdapter` / `DevPreviewAuthAdapter`.
   - No changes are needed in `LoginPage.tsx`, `ProtectedRoute.tsx`, or any ASHA dashboard page.

---

## 8. Instructions for Adding Future Roles

1. Add the new role identifier to `CONFIRMED_ROLES` in `src/types/domain.ts` (once confirmed by backend).
2. Create the role's module directory under `src/roles/<role_name>/` with its route tree component.
3. Register the role configuration in `ROLE_REGISTRY` inside `src/roles/roleRegistry.ts` (`role`, `displayName`, `basePath`, `defaultPath`, `navItems`).
4. Add a `<Route path="<basePath>/*" element={<ProtectedRoute requiredRole="<ROLE>">...</ProtectedRoute>} />` entry in `src/app/AppRouter.tsx`.
5. No changes to `LoginPage.tsx` are required; users with unconfigured roles automatically see `AccessPendingPage.tsx`.

---

## 9. Known Limitations

- **No local `data/` directory in repository:** Live FastAPI data endpoints cannot serve synthetic register records until `data/` is provided locally.
- **AI/ML service not yet present:** Chat responses in dev mode are UI preview placeholders only; protocol retrieval, danger-sign classification, and refusal classification require Akhil's backend.
- **Read-only backend visit & alert state:** Marking visits complete or acknowledging/referring escalation alerts is not persisted to any backend database yet.
- **Frontend role checks are UI-only:** True authorization must be enforced on backend APIs once authentication is finalized.
