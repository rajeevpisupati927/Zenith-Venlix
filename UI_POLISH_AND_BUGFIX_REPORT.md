# Swasthya Saathi (MedShield) — UI Polish & Bugfix Report

**Target Scope:** `FULL_CODE/frontend/` (React 19 + TypeScript + Vite 8)  
**Design Palette Preserved:** `#03045E`, `#0077B6`, `#00B4D8`, `#90E0EF`, `#CAF0F8` + neutrals  
**Note on Scope:** Existing project architecture, routes, adapters, SQLite/sync engine, Android/Capacitor config, and backend/AI contracts were preserved intact without commits or pushes.

---

## 1. Summary of Visual Refinements

- **Calm Ambient Background Depth (`src/theme/tokens.css`, `src/theme/global.css`):** Added ultra-low-opacity radial ambient gradients over the canvas in both Light and Dark themes; switched `body` background attachment to `scroll` on `<= 920px` viewports to avoid mobile scroll jank.
- **Selective Glassmorphism:** Preserved `backdrop-filter` blur on sticky navigation chrome and desktop cards (`>= 921px`), while disabling card blur on mobile (`<= 920px`) for smoother performance on low-end Android devices.
- **Dark Mode Eye Comfort:** Removed the cyan halo glow on `--logo-drop-shadow` in Dark Mode and added explicit background/text styling on `.ss-input option` so native `<select>` dropdowns remain legible in Dark Mode.
- **Palette Consistency:** Removed an unrelated `#0ea5e9` fallback color in `FormattedProtocolText.tsx`, replacing it with `var(--accent-primary)`.

---

## 2. Subtle Effects Added

- **Interactive Card Elevation (`global.css`):** Hovering `.ss-card-interactive` cards on pointer-capable devices (`@media (hover: hover) and (pointer: fine)`) produces a subtle `-2px` lift, `--shadow-card-hover` enhancement, `--border-strong` transition, and `--bg-surface-hover` tint. Disabled on touchscreens and under `prefers-reduced-motion`.
- **Button Feedback (`global.css`):** Added tactile hover shadow enhancement on `.ss-btn-primary` alongside existing `scale(0.985)` press feedback and accessible `:focus-visible` focus rings.
- **Navigation Transitions (`Sidebar.tsx`, `BottomNavigation.tsx`, `global.css`):** Replaced inline `NavLink` styles with `.ss-nav-link` / `.ss-bottom-nav-link` classes providing smooth hover and active transitions without route remounting.
- **Page & Modal Entrance Animations (`global.css`, `AppShell.tsx`):** Short `180ms–200ms` fade + `6px–8px` vertical transitions (`ss-fade-slide-up`, `ss-modal-enter`) disabled when `prefers-reduced-motion: reduce` is enabled.
- **Calm Loading Skeletons (`global.css`, `tokens.css`):** Upgraded `.ss-skeleton` from harsh opacity pulsing to a soft, low-contrast `1.8s` shimmer using `--shimmer-base` and `--shimmer-highlight`.

---

## 3. Confirmed Bugs Found (Audit)

1. **Unreadable Error Text (`var(--priority-1-text)` on light/muted surfaces):** `VoiceNoteControl.tsx`, `HouseholdDetailsPage.tsx`, and `ProfilePage.tsx` applied `color: var(--priority-1-text)` directly over light/muted containers. Because `--priority-1-text` is `#ffffff` in Light Mode and `#03045E` in Dark Mode (meant only for `--priority-1-bg`), error messages became white-on-white in Light Mode and dark-navy-on-slate in Dark Mode.
2. **Mobile Header Horizontal Overflow (`Header.tsx`):** Five `flex-shrink: 0` controls (date badge, data source badge, sync badge, theme toggle, profile icon) squeezed or overflowed the `<h1>` title on `360px`–`430px` mobile screens.
3. **Duplicate Refusal Text (`ChatMessage.tsx`):** When `message.refused` was `true`, `ChatMessage` rendered `message.text` in `<p>` and then rendered the exact same `message.text` again inside `<RefusalCard>`.
4. **Mobile Chat Input Flex Overflow (`AIAssistantPage.tsx`):** The chat `<input>` lacked `minWidth: 0`, allowing narrow-screen flex min-width defaults to crowd the Send button; container height also used `vh` rather than `dvh`.
5. **Modal Accessibility & State Cleanup (`Modal.tsx`, `HouseholdDetailsPage.tsx`):** `Modal` did not lock background scroll, move focus to the dialog, or restore focus on close; `HouseholdDetailsPage` did not reset `completionError` on household change or `memberNoteText`/`memberNoteFeedback` on modal close.
6. **Long Name Wrapping (`VisitCard.tsx`, `HouseholdCard.tsx`):** Card headings lacked `overflowWrap: 'anywhere'` and `minWidth: 0` protection against long strings on `360px` screens.
7. **Login Safe-Area / Short Viewport Overlap (`LoginPage.tsx`):** Fixed-position `ThemeToggle` could overlap the centered brand header on short mobile screens.
8. **Unrelated Fallback Color (`FormattedProtocolText.tsx`):** Blockquote border referenced non-existent `--brand-primary` with fallback `#0ea5e9` instead of `var(--accent-primary)`.

---

## 4. Bugs Fixed

- Fixed error-text contrast in `VoiceNoteControl.tsx`, `HouseholdDetailsPage.tsx`, and `ProfilePage.tsx` by using `var(--text-heading)` on `var(--priority-1-surface)` / `var(--priority-1-border)` containers.
- Fixed mobile header overflow in `Header.tsx` + `global.css` (`.ss-header-meta-hide-sm` below `640px` + `flex: 1; minWidth: 0` on title).
- Eliminated duplicate refusal message text in `ChatMessage.tsx` and aligned assistant label (`MedShield Assistant`).
- Added `minWidth: 0` to the AI chat input and `dvh`-based container sizing in `AIAssistantPage.tsx`.
- Added body scroll locking, focus entry (`panelRef`), focus restoration, and unique `useId()` title linkage in `Modal.tsx`; added modal/household error state resets in `HouseholdDetailsPage.tsx`.
- Added `minWidth: 0` and `overflowWrap: 'anywhere'` in `VisitCard.tsx` and `HouseholdCard.tsx`.
- Added top clearance (`calc(68px + env(safe-area-inset-top, 0px))`) in `LoginPage.tsx`.
- Replaced `#0ea5e9` fallback with `var(--accent-primary)` in `FormattedProtocolText.tsx`.

---

## 5. Files Modified

- `FULL_CODE/frontend/src/theme/tokens.css`
- `FULL_CODE/frontend/src/theme/global.css`
- `FULL_CODE/frontend/src/auth/LoginPage.tsx`
- `FULL_CODE/frontend/src/components/common/FormattedProtocolText.tsx`
- `FULL_CODE/frontend/src/components/common/Modal.tsx`
- `FULL_CODE/frontend/src/components/common/VoiceNoteControl.tsx`
- `FULL_CODE/frontend/src/components/dashboard/ChatMessage.tsx`
- `FULL_CODE/frontend/src/components/dashboard/HouseholdCard.tsx`
- `FULL_CODE/frontend/src/components/dashboard/VisitCard.tsx`
- `FULL_CODE/frontend/src/components/navigation/AppShell.tsx`
- `FULL_CODE/frontend/src/components/navigation/BottomNavigation.tsx`
- `FULL_CODE/frontend/src/components/navigation/Header.tsx`
- `FULL_CODE/frontend/src/components/navigation/Sidebar.tsx`
- `FULL_CODE/frontend/src/roles/asha/AIAssistantPage.tsx`
- `FULL_CODE/frontend/src/roles/asha/HouseholdDetailsPage.tsx`
- `FULL_CODE/frontend/src/roles/asha/ProfilePage.tsx`
- `UI_POLISH_AND_BUGFIX_REPORT.md` (this report)

---

## 6. Light-Mode Verification Results

- **Code & Token Audit:** Verified all Light Mode surfaces, borders, badges, inputs, modals, skeletons, and error banners reference centralized `--bg-*`, `--text-*`, and `--priority-*` tokens. Fixed the critical Light Mode `--priority-1-text` (`#ffffff`) on light surface contrast bug in `VoiceNoteControl.tsx`, `HouseholdDetailsPage.tsx`, and `ProfilePage.tsx`.
- **Live Browser Render:** Blocked in this environment (`DevToolsActivePort` unavailable; Chrome remote debugging not enabled).

## 7. Dark-Mode Verification Results

- **Code & Token Audit:** Verified Dark Mode tokens (`#090E1A`, `#121B2E`, `#19243B`), softened logo shadow (removed cyan glow), added explicit `.ss-input option` background/text styling, and fixed `--priority-1-text` (`#03045E`) contrast on dark error feedback blocks.
- **Live Browser Render:** Blocked in this environment (`DevToolsActivePort` unavailable).

## 8. Mobile Responsiveness Verification

- **Layout Audit (`360px`–`1440px`):** Fixed `Header.tsx` narrow-phone overflow via `.ss-header-meta-hide-sm` (`<= 640px`), fixed `AIAssistantPage.tsx` input flex shrink (`minWidth: 0`), fixed `LoginPage.tsx` top toggle clearance, added mobile modal padding (`<= 520px`), disabled card `backdrop-filter` and `background-attachment: fixed` on `<= 920px` for Android smoothness, and added `overflowWrap: 'anywhere'` to visit/household cards.
- **Live Viewport Capture:** Blocked in this environment (`DevToolsActivePort` unavailable).

---

## 9. Build and Lint Results

Commands run in `FULL_CODE/frontend/` after final code edits:

- **`npm run typecheck` (`tsc --noEmit`):** **PASS** (`0` errors).
- **`npm test` (`vitest run`):** **PASS** — `5` test files passed, `1` skipped (`visParity.test.ts` and `2` data-dependent tests skipped because local git-ignored `data/` is absent); **`15` passed, `4` skipped (`19` total)** in `3.37s`.
- **`npm run build` (`tsc --noEmit && vite build`):** **PASS** — built `2324` modules in `1.06s` (`dist/assets/index-DLO2zCTn.css` `14.70 kB`, `dist/assets/index-GqecKJa6.js` `525.86 kB`).
- **Lint Script:** No `lint` script is configured in `FULL_CODE/frontend/package.json`.

---

## 10. Remaining Issues or Blocked Tests

- **Live Browser / Visual Verification Blocked:** Google Chrome remote debugging (`DevToolsActivePort`) was not running on the host machine, so live DOM/pixel verification across viewports and themes could not be executed automatically.
- **Data-Dependent Vitest Cases Skipped:** `visParity.test.ts` and data-package tests in `offlineSqliteAndAuth.test.ts` / `stretchSyncAndVoice.test.ts` require the local git-ignored `data/` directory (`4` skipped tests out of `19`).
- **Vite Bundle Size Info:** Vite reported `dist/assets/index-GqecKJa6.js` (`525.86 kB`, `148.59 kB` gzip) exceeding the 500 kB advisory threshold due to bundled SQLite/Capacitor dependencies; no structural refactoring was performed per change-control rules (future route-level `React.lazy` splitting is recommended).
