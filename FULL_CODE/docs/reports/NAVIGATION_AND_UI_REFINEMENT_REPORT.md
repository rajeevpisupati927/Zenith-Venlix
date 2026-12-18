# Swasthya Saathi — Navigation Reorganization & UI/UX Refinement Report

## 1. Files Created & Modified

### Created
- `FULL_CODE/frontend/src/roles/asha/FieldMapsPage.tsx` — New **Field Maps & Routes** page (`/asha/field-maps`) built on existing `useAuth`, `useHouseholds`, and `useVisits` hooks with honest integration status for pending GPS coordinates/offline map tiles and village-grouped household routing.
- `FULL_CODE/frontend/src/components/navigation/FloatingAIButton.tsx` — Responsive fixed bottom-right **Ask AI** floating action button (`.ss-fab-ai`) routing to the existing `/asha/assistant` screen.

### Modified
- `FULL_CODE/frontend/src/roles/roleRegistry.ts` — Added `'maps'` to `RoleNavItem['iconKey']` and replaced the `'ai'` navigation item between `households` and `alerts` with `'field-maps'` (`Field Maps & Routes` / mobile label `Maps`, route `/asha/field-maps`).
- `FULL_CODE/frontend/src/roles/asha/AshaRoutes.tsx` — Registered `<Route path="field-maps" element={<FieldMapsPage />} />` while preserving `<Route path="assistant" element={<AIAssistantPage />} />` and all existing routes.
- `FULL_CODE/frontend/src/components/navigation/NavIcon.tsx` — Added `MapPinned` icon rendering for `iconKey === 'maps'`.
- `FULL_CODE/frontend/src/components/navigation/BottomNavigation.tsx` — Added `title={item.label}` accessibility attribute on mobile bottom navigation links while keeping the primary 5-item bar (`Home`, `Visits`, `Houses`, `Maps`, `Alerts`).
- `FULL_CODE/frontend/src/components/navigation/AppShell.tsx` — Updated `pageTitle` resolution so `/asha/assistant` displays `'AI Health Assistant'` instead of falling back to `'MedShield'`, and mounted `<FloatingAIButton hidden={isChatRoute || isKeyboardOpen} />`.
- `FULL_CODE/frontend/src/theme/global.css` — Added `.ss-surface-supporting`, `.ss-fab-ai` light/dark styling and responsive mobile/desktop breakpoints, `.ss-content` bottom scroll clearance above the floating button, `.ss-bottom-nav-link-active::after` crisp indicator, and `@media (prefers-reduced-motion: reduce)` handling.

---

## 2. Navigation Changes Made

1. **Removed AI Chat from Bottom Navigation & Sidebar Nav List:**
   - Replaced the `ai` item in `ROLE_REGISTRY.ASHA_WORKER.navItems` (`FULL_CODE/frontend/src/roles/roleRegistry.ts`) without deleting `AIAssistantPage.tsx` or `/asha/assistant`.
2. **Promoted Field Maps & Routes to Bottom Navigation & Desktop Sidebar:**
   - Mobile bottom navigation (`BottomNavigation.tsx`, rendering the first 5 items) now displays: `Home` → `Visits` → `Houses` → **`Maps`** → **`Alerts`**, putting `Households`, `Field Maps & Routes`, and `Alerts` in the requested order.
   - Desktop `Sidebar.tsx` consumes the same `roleConfig.navItems`, displaying `Field Maps & Routes` in the exact corresponding position between `Households` and `Alerts & Refusals`.
3. **Existing Feature Discovery & Limitation Handling (`FieldMapsPage.tsx`):**
   - Repository-wide search confirmed no prior `Field Maps & Routes` component, route, map tile asset, or household GPS latitude/longitude field (`HouseholdSummaryOut` only includes `village` and `house_no`) existed in `FULL_CODE/`.
   - Rather than fabricating fake coordinates or map distances, `FieldMapsPage.tsx` displays an explicit **"Interactive Map Tiles & GPS Coordinates Pending"** notice alongside a functional village-grouped household route organizer using real `useHouseholds` and `useVisits` records, sorted by `highest_priority`, `due_items_count`, and `house_no`, with direct links to `/asha/households/:householdId` and `/asha/visits`.

---

## 3. Floating AI Assistant Button & Visual Refinements

- **Floating AI Assistant (`FloatingAIButton.tsx` + `global.css`):**
  - Fixed bottom-right (`right: 24px; bottom: 24px` on desktop; `right: 14px; bottom: calc(var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px) + 14px)` at `<= 920px`).
  - Compact `48px × 48px` circular icon button below `640px` (`width: 48px; height: 48px`), expanding cleanly to a pill with `"Ask AI"` label on tablet/desktop (`>= 640px`).
  - Automatically hides when already on `/asha/assistant` (`isChatRoute`) or when the mobile soft keyboard is open (`isKeyboardOpen`).
  - Styled strictly with Deep Twilight (`#03045E`) primary background, crisp white label, and restrained Turquoise Surf (`#00B4D8`) / Frosted Blue (`#90E0EF`) AI accents with soft elevation and focus rings — zero harsh neon glow or continuous animations.
- **Colour Hierarchy & Light/Dark Consistency:**
  - General navigation active top bar uses `#03045E` (`var(--palette-deep-navy)`) in Light Mode and Pale Cyan (`var(--palette-pale-cyan, #caf0f8)`) in Dark Mode, reserving `#00B4D8` / `#90E0EF` strictly for AI surfaces and `.ss-fab-ai`.
  - Supporting notice container `.ss-surface-supporting` uses `#CAF0F8` (`var(--palette-pale-cyan)`) in Light Mode and restrained translucent cyan-tinted surface on Dark Mode.
  - Added bottom scroll padding on `.ss-content:not(.ss-content--chat)` (`84px` desktop, `calc(var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px) + 78px)` mobile) so scrollable content clears the floating AI button.

---

## 4. Verification Results

### Static & Automated Build/Test Checks (`FULL_CODE/frontend/`)
- **`npm run typecheck` (`tsc --noEmit`):** Passed with `0` errors.
- **`npm test` (`vitest run`):** `6` test files passed, `1` skipped (`7` total); `20` tests passed, `7` skipped (`27` total) — skipped tests require local `data/` JSON/CSV fixtures absent in the working tree.
- **`npm run build` (`tsc --noEmit && vite build`):** Passed in `833ms` (2,328 modules transformed; `dist/index.html` `0.57 kB`, `dist/assets/index-DU6zjM0L.css` `22.54 kB`, `dist/assets/index-3YU8yJn9.js` `564.98 kB`).

### Live Browser / Responsive Verification Status
- **Vite Dev Server:** Running locally on `http://127.0.0.1:3000/` (`VITE v8.4.4`).
- **Automated Chrome DevTools Inspection (360px, 390px, 430px, 768px, 1024px, 1440px):** **Blocked** — Chrome DevTools MCP reported `Could not find DevToolsActivePort for chrome at C:\Users\Rajeev\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` (`ENOENT`). Remote debugging is not enabled in Chrome on this machine (`chrome://inspect/#remote-debugging`), so live DOM/screenshot verification in Chrome could not be executed automatically.

---

## 5. Remaining Limitations & Next Steps

1. **Pending Map Tiles & GPS Coordinates:** Backend `HouseholdSummaryOut` and local SQLite schema do not yet store household `latitude`/`longitude` or offline map tile bundles; `FieldMapsPage.tsx` currently operates in honest Village & House Number routing mode.
2. **Manual / Remote-Debugging Browser Check:** Enable Chrome remote debugging at `chrome://inspect/#remote-debugging` (or open `http://127.0.0.1:3000/` directly in Chrome/Edge DevTools) to visually verify Light/Dark rendering and responsive breakpoints (`360px`–`1440px`).
3. **Git Status:** Changes remain local and uncommitted/unpushed as requested.
