# Swasthya Saathi — Phone-Only Offline Architecture (`FULL_CODE/docs/OFFLINE_ARCHITECTURE.md`)

**Scope:** Standalone Android Capacitor application for **Chandrapuri Block** (ZENITH '26 · HC-05), operating with no laptop, no internet, no Wi-Fi hotspot, and no FastAPI runtime dependency for data, authentication, or VIS daily visit-list computation.

---

## 1. Component Architecture

```text
Android APK (org.chandrapuri.swasthyasaathi)
├── React 19 + TypeScript + Vite 8 UI (dist/ -> assets/public/)
│   ├── HashRouter + Capacitor @capacitor/app hardware back-button handler
│   ├── AuthProvider -> OfflineSqliteAuthAdapter (PBKDF2-SHA256 + Capacitor Preferences)
│   ├── DataService -> OfflineDataAdapter -> OfflineSqliteDataService
│   └── AIService -> NativePluginAIAdapter -> SwasthyaAi Capacitor Plugin [PENDING Akhil]
├── Local TypeScript VIS Engine (src/data_engine/)
│   ├── loader.ts / cleaner.ts / mapping.ts / visParser.ts / rules.ts / visitList.ts
│   └── Deterministic UTC calendar arithmetic (TODAY = 2026-10-26)
├── Local SQLite Storage (src/storage/)
│   ├── Capacitor Native Android: @capacitor-community/sqlite (swasthya_saathi.db)
│   ├── Web / Automated Tests: sql.js WASM SQLite
│   └── Bundled Data Package: public/offline/data_package.v1.json (git-ignored)
└── Reference Python Pipeline (FULL_CODE/data_engine/ + api/)
    └── Preserved intact for offline package generation, regression tests, and parity checks
```

---

## 2. Runtime Lifecycle (Phone-Only)

1. **Initial Boot & Package Import (`ensureOfflineDatabaseReady`):**
   - Opens `swasthya_saathi` SQLite database and applies versioned schema migrations (`SCHEMA_MIGRATIONS`, currently v1).
   - Reads bundled `/offline/data_package.v1.json` directly from APK local assets (`https://localhost/offline/data_package.v1.json`).
   - Checks `data_package_metadata.source_checksum`.
     - If matching, skips re-import so existing `asha_credentials`, `visit_completion`, and `alert_acknowledgement` rows remain intact.
     - If new/updated, validates `contains_credentials === false`, executes the TypeScript VIS engine (`runVisitPipelineFromTables`), populates `asha`, `household`, `member`, `visit`, and `data_package_metadata` inside a single SQLite transaction, and runs `PRAGMA integrity_check`.
2. **Offline Authentication (`OfflineSqliteAuthAdapter`):**
   - **Provisioning (`provisionAccount`):** Verifies `asha_id` and registered `asha_name` against SQLite `asha`, generates a 16-byte cryptographic salt (`crypto.getRandomValues`), derives a 256-bit key using `PBKDF2-HMAC-SHA256` (`100,000` iterations), and stores only `{ password_hash, password_salt, hash_algorithm, iterations }` in `asha_credentials`. Zero plaintext passwords exist in the data package, APK, or SQLite.
   - **Sign-In (`login`):** Verifies PBKDF2 hash with constant-time comparison and writes an expiring `AuthSession` (`12h` standard / `7d` with Remember Me) to `@capacitor/preferences` (Android `SharedPreferences`) + WebStorage.
   - **Force-Stop & Reboot Persistence:** Both SQLite (`swasthya_saathi.db`) and `SharedPreferences` survive app termination, force-stop, and device reboot.
3. **Persistent Field Updates (`visit_completion` & `alert_acknowledgement`):**
   - Marking a visit completed inserts a record into `visit_completion` inside a transaction (`UNIQUE(visit_key)` and `UNIQUE(member_id, due_item)` prevent duplicates).
   - Alert status changes (`open` / `acknowledged` / `referred`) persist transactionally in `alert_acknowledgement`.
   - Note: No remote sync queue is claimed or implemented; all persistence is local to the phone.

---

## 3. Module Ownership & Offline Readiness Boundary

| Team Member | Scope in Phone-Only APK | Status |
|---|---|---|
| **Vidwan (Backend & Data)** | TypeScript VIS engine (`src/data_engine/*`), `build_offline_package.py`, SQLite schema/migrations, `OfflineSqliteDataService` | Complete (verified in automated Node/SQLite parity tests) |
| **Rajeev (Frontend, Android & Offline Auth)** | Capacitor Android project, `@capacitor-community/sqlite` + `@capacitor/preferences`, `OfflineSqliteAuthAdapter`, offline UI adapters, persistent visit/alert UI | Complete in code/build (physical-phone airplane-mode test pending device) |
| **Akhil (AI / ML)** | Native Android `SwasthyaAi` Capacitor plugin (on-device LLM + RAG + protocol citations + hard-coded ESC danger escalation + SCP refusal layer) | **PENDING** (clean HTTP-independent boundary ready in `nativeAiPlugin.ts`) |
