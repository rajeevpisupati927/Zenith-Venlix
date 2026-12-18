# Offline Data, SQLite, Auth & AI Contract (`FULL_CODE/docs/OFFLINE_DATA_CONTRACT.md`)

**Applies to:** `FULL_CODE/frontend/src/storage/`, `FULL_CODE/frontend/src/services/`, and `FULL_CODE/scripts/build_offline_package.py`.

---

## 1. Versioned Offline Data Package (`data_package.v1.json`)

Generated locally by `python -m scripts.build_offline_package` (git-ignored under `FULL_CODE/frontend/public/offline/`):

- `package_version`: `"1.0.0"`
- `schema_version`: `1`
- `generated_at`: UTC ISO-8601 timestamp
- `reference_date`: `"2026-10-26"` (fixed Chandrapuri Block reference date)
- `synthetic_data_only`: `true`
- `contains_credentials`: `false` (strictly enforced; importer rejects any package containing credentials)
- `source_checksum`: SHA-256 hex digest of canonical `{ ashas, households, members, vis_markdown }`
- `counts`: `{ ashas, households, members, expected_visit_items }`
- `vis_protocol`: `{ document_title, reference_date, section_count, sections[], markdown }`
- `ashas[]`: `{ asha_id, asha_name, villages[] }`
- `households[]`: `{ household_id, village, asha_id, house_no, head_member_id, head_name, members_count }`
- `members[]`: 28-column raw register records (validated & cleaned before packaging)

---

## 2. Shared SQLite Schema (`CURRENT_SCHEMA_VERSION = 1`)

Defined in `FULL_CODE/frontend/src/storage/schema.ts`:

1. **`schema_migrations`**: `(version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)`
2. **`asha`**: `(asha_id PRIMARY KEY, asha_name, villages_json, households_count, members_count)`
3. **`asha_credentials`**: `(asha_id PRIMARY KEY FK->asha, password_hash, password_salt, hash_algorithm, iterations, is_active, provisioned_at, updated_at)`
4. **`household`**: `(household_id PRIMARY KEY, house_no, village, asha_id FK->asha, head_member_id, head_name, members_count)`
5. **`member`**: `(member_id PRIMARY KEY, household_id FK->household, village, asha_id FK->asha, ..., raw_json)`
6. **`visit`**: `(visit_key PRIMARY KEY, member_id FK->member, member_name, household_id FK->household, house_no, village, asha_id FK->asha, due_item, priority CHECK(1..3), status CHECK('overdue'|'due_today'|'due_this_week'), due_date, is_high_risk, source_section, rule_id, UNIQUE(member_id, due_item))`
7. **`visit_completion`**: `(completion_id PRIMARY KEY, visit_key UNIQUE FK->visit, member_id FK->member, due_item, asha_id FK->asha, completed_at, notes, UNIQUE(member_id, due_item))`
8. **`alert_acknowledgement`**: `(alert_id PRIMARY KEY, asha_id, member_id, household_id, status CHECK('open'|'acknowledged'|'referred'|'resolved'), source_section, title, description, severity, trigger_source, recommended_action, recorded_at, updated_at, updated_by_asha_id)`
9. **`data_package_metadata`**: `(package_id PRIMARY KEY, package_version, schema_version, reference_date, generated_at, imported_at, source_checksum, ashas_count, households_count, members_count, visits_count, vis_protocol_json)`

### Migration Strategy
- `runMigrations(db)` enables `PRAGMA foreign_keys = ON`, queries `schema_migrations`, and applies unapplied migrations sequentially inside SQLite transactions.
- Package upgrades (`source_checksum` changes) refresh read-only reference tables (`asha`, `household`, `member`, `visit`, `data_package_metadata`) while preserving `asha_credentials`, `visit_completion`, and `alert_acknowledgement`.

---

## 3. TypeScript Service & Auth Interfaces

### Data Service (`OfflineSqliteDataService` / `DataAdapter`)
- `getHealth(): Promise<DataHealthOut>`
- `getPackageStatus(): Promise<OfflinePackageStatusOut>`
- `getAshas(): Promise<AshaListOut>`
- `getVisitList(ashaId, filters?): Promise<VisitListOut>` (returns pending `items`, `completed_items_count`, `completed_items`)
- `getHouseholds({ ashaId?, village? }): Promise<HouseholdListOut>`
- `getHousehold(householdId): Promise<HouseholdDetailOut>`
- `getMember(memberId): Promise<MemberDetailOut>`
- `getMemberContextForAI(memberId): Promise<MemberDetailOut>`
- `completeVisit({ memberId, dueItem, ashaId, notes? }): Promise<VisitCompletionResult>`
- `getEscalationAlerts(ashaId?): Promise<{ items, isBackendSupported, note? }>` (deterministic `VIS-2.3` / `VIS-5.1` alerts merged with SQLite `alert_acknowledgement`)
- `updateAlertStatus({ alert, ashaId, nextStatus }): Promise<{ alert_id, status, updated_at }>`

### Offline Auth (`OfflineSqliteAuthAdapter` / `AuthAdapter`)
- `provisionAccount({ ashaId, ashaName, password })`: verifies ASHA against SQLite `asha`, stores salted `PBKDF2-SHA256` (`100,000` iterations) hash in `asha_credentials`.
- `login({ identifier, password, rememberMe })`: verifies PBKDF2 hash locally, returns `AuthSession` (`source: 'offline_sqlite'`, `expiresAt`: +12h or +7d).
- `restoreSession()` / `restoreSessionAsync()`: restores from `@capacitor/preferences` & WebStorage; purges expired sessions.
- `logout()`: clears `@capacitor/preferences` & WebStorage.

### Error Handling
- Duplicate visit completions throw explicit error mentioning the prior completion timestamp (enforced both in service check and `UNIQUE(visit_key)` SQLite constraint).
- Unprovisioned ASHA login throws `AuthServiceError('ACCOUNT_NOT_PROVISIONED', ...)`.
- Invalid credentials throw `AuthServiceError('INVALID_CREDENTIALS', ...)`.
- Missing offline package surfaces an explicit fetch/import error without falling back to fake data.
