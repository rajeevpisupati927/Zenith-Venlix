import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OfflineSqliteAuthAdapter } from '../../services/auth/offlineAuthAdapter';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import { CANONICAL_REQUIRED_TABLES, CURRENT_SCHEMA_VERSION, SCHEMA_MIGRATIONS } from '../schema';
import {
  createRawTestDatabaseWithoutMigrations,
  runMigrations,
  validateCanonicalSchema,
} from '../sqliteDriver';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('SQLite Migration Scenarios A-F & Canonical Schema Validation', () => {
  it('A: initializes fresh empty database with canonical schema and user_version', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    await runMigrations(db);
    await validateCanonicalSchema(db);

    const uv = await db.query<{ user_version: number }>('PRAGMA user_version;');
    expect(Number(uv[0].user_version)).toBe(CURRENT_SCHEMA_VERSION);

    const migs = await db.query<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC;',
    );
    expect(migs.map((m) => Number(m.version))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const syncMaster = await db.query<{ sql: string }>(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sync_queue';`,
    );
    expect(syncMaster[0].sql).toContain('followup_task_upsert');
    expect(syncMaster[0].sql).toContain('care_event_record');
    expect(syncMaster[0].sql).toContain('document_verification_audit');
    expect(syncMaster[0].sql).toContain('household_location_upsert');
    expect(syncMaster[0].sql).toContain('geo_group_upsert');
    expect(syncMaster[0].sql).toContain('route_plan_upsert');
    await db.close();
  });

  it('B: upgrades from v1 schema with existing rows and PRAGMA user_version=0 without losing data', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    const m1 = SCHEMA_MIGRATIONS.find((m) => m.version === 1)!;
    for (const stmt of m1.statements) {
      await db.execute(stmt);
    }
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'initial_offline_schema', '2026-10-26T00:00:00Z');`,
    );
    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 1, 1);`,
    );
    await db.run(
      `INSERT INTO household (household_id, house_no, village, asha_id, head_member_id, head_name, members_count)
       VALUES ('HH-1', '101', 'Amrapur', 'ASHA-096P', 'M-1', 'Rekha', 1);`,
    );
    await db.run(
      `INSERT INTO member (
        member_id, household_id, village, asha_id, name, relation, sex,
        anc_visits_count, td_doses_json, hbnc_visits_done_json, child_vaccines_json, raw_json
      ) VALUES ('M-1', 'HH-1', 'Amrapur', 'ASHA-096P', 'Rekha', 'Self', 'F', 1, '{}', '[]', '{}', '{}');`,
    );

    // Upgrade from v1 -> v3
    await runMigrations(db);
    await validateCanonicalSchema(db);

    const preserved = await db.query<{ member_id: string; name: string }>(
      `SELECT member_id, name FROM member WHERE member_id = 'M-1';`,
    );
    expect(preserved).toHaveLength(1);
    expect(preserved[0].name).toBe('Rekha');
    await db.close();
  });

  it('C: upgrades from v2 schema where user_version=0 without duplicate-column ALTER failure', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    const m1 = SCHEMA_MIGRATIONS.find((m) => m.version === 1)!;
    for (const stmt of m1.statements) {
      await db.execute(stmt);
    }
    await db.execute(`ALTER TABLE member ADD COLUMN raw_register_json TEXT;`);
    await db.execute(`ALTER TABLE data_package_metadata ADD COLUMN vis_markdown TEXT;`);
    await db.execute(`ALTER TABLE data_package_metadata ADD COLUMN last_evaluated_date TEXT;`);
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'initial_offline_schema', '2026-10-26T00:00:00Z');`,
    );
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (2, 'dynamic_operational_date_recalc', '2026-10-26T00:00:00Z');`,
    );
    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 1, 1);`,
    );

    await runMigrations(db);
    await validateCanonicalSchema(db);

    const migs = await db.query<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC;',
    );
    expect(migs.map((m) => Number(m.version))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    await db.close();
  });

  it('D: reopening an already upgraded v3 database is idempotent', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    await runMigrations(db);
    await runMigrations(db);
    await runMigrations(db);
    await validateCanonicalSchema(db);
    const tables = await db.query<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`,
    );
    const names = new Set(tables.map((t) => t.name));
    for (const req of Object.keys(CANONICAL_REQUIRED_TABLES)) {
      expect(names.has(req)).toBe(true);
    }
    await db.close();
  });

  it('E: recovers cleanly from interrupted/partial migrations without losing existing rows', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    const m1 = SCHEMA_MIGRATIONS.find((m) => m.version === 1)!;
    for (const stmt of m1.statements) {
      await db.execute(stmt);
    }
    // Simulate broken interrupted state: schema_migrations claims v1, v2, v3 are done,
    // even though v2 column raw_register_json & v3 tables were never created!
    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 0, 0);`,
    );
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, 'initial_offline_schema', '2026-10-26T00:00:00Z');`,
    );
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (2, 'dynamic_operational_date_recalc', '2026-10-26T00:00:00Z');`,
    );
    await db.run(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (3, 'offline_notes_and_sync_queue', '2026-10-26T00:00:00Z');`,
    );

    await runMigrations(db);
    await validateCanonicalSchema(db);

    const ashas = await db.query<{ asha_id: string }>(`SELECT asha_id FROM asha;`);
    expect(ashas.map((a) => a.asha_id)).toEqual(['ASHA-096P']);
    await db.close();
  });

  it.skipIf(!HAS_PACKAGE)(
    'F & Auth: preserves existing records + pending sync queue across upgrades and blocks unverified password overwrite',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createRawTestDatabaseWithoutMigrations();
      await runMigrations(db);
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const visits = await dataSvc.getVisitList('ASHA-096P');
      const v0 = visits.items[0];
      await dataSvc.completeVisit({
        memberId: v0.member_id,
        dueItem: v0.due_item,
        ashaId: 'ASHA-096P',
        notes: 'Saved before restart',
      });
      await dataSvc.addFollowupNote({
        ashaId: 'ASHA-096P',
        householdId: v0.household_id,
        memberId: v0.member_id,
        noteText: 'రక్తపోటు పరీక్ష జరిగింది',
      });

      // Re-run migrations + re-import package (simulating app reopen / update)
      await runMigrations(db);
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const qAfter = await db.query<{ status: string }>(`SELECT status FROM sync_queue;`);
      expect(qAfter).toHaveLength(2);
      expect(qAfter.every((r) => r.status === 'pending')).toBe(true);

      // Auth hardening: cannot silently overwrite already-provisioned local credential without currentPassword
      const auth = new OfflineSqliteAuthAdapter(db);
      await auth.provisionAccount({
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        password: 'InitialPassword#1',
      });
      await expect(
        auth.provisionAccount({
          ashaId: 'ASHA-096P',
          ashaName: 'Sunaina Devi',
          password: 'HijackPassword#2',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

      // Valid currentPassword allows update
      await auth.provisionAccount({
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        password: 'UpdatedPassword#2',
        currentPassword: 'InitialPassword#1',
      });
      await expect(
        auth.login({ identifier: 'ASHA-096P', password: 'InitialPassword#1', rememberMe: false }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

      await db.close();
    },
    15_000,
  );

  it('G: upgrades populated v4 DB to v5 preserving existing sync_queue rows and rolls back cleanly on migration error', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    for (const mig of SCHEMA_MIGRATIONS.filter((m) => m.version <= 4)) {
      await db.transaction(async () => {
        for (const stmt of mig.statements) {
          await db.execute(stmt);
        }
        if (mig.addColumns) {
          for (const col of mig.addColumns) {
            await db.execute(`ALTER TABLE "${col.table}" ADD COLUMN ${col.definition};`);
          }
        }
        await db.run(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, '2026-10-26T00:00:00Z');`,
          [mig.version, mig.name],
        );
      });
    }

    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 1, 1);`,
    );
    await db.run(
      `INSERT INTO household (household_id, house_no, village, asha_id, head_member_id, head_name, members_count)
       VALUES ('HH-1', '101', 'Amrapur', 'ASHA-096P', 'M-1', 'Rekha', 1);`,
    );
    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-LEGACY-1', 'followup_note', 'FN-1', 'ASHA-096P', '{"note_id":"FN-1"}', 'pending', 0, '2026-10-26T08:00:00Z', '2026-10-26T08:00:00Z');`,
    );

    await expect(
      db.transaction(async () => {
        await db.run(
          `INSERT INTO sync_queue (
            operation_id, operation_type, entity_key, asha_id, payload_json,
            status, retry_count, created_at, updated_at
          ) VALUES ('OP-TEMP', 'followup_note', 'FN-2', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T09:00:00Z', '2026-10-26T09:00:00Z');`,
        );
        await db.execute(`CREATE TABLE invalid_sql_boom (bad SYNTAX`);
      }),
    ).rejects.toThrow();

    const rowsAfterRollback = await db.query<{ operation_id: string }>(
      `SELECT operation_id FROM sync_queue;`,
    );
    expect(rowsAfterRollback.map((r) => r.operation_id)).toEqual(['OP-LEGACY-1']);

    await runMigrations(db);
    await validateCanonicalSchema(db);

    const rowsAfterV5 = await db.query<{ operation_id: string }>(
      `SELECT operation_id FROM sync_queue;`,
    );
    expect(rowsAfterV5.map((r) => r.operation_id)).toEqual(['OP-LEGACY-1']);

    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-V5-TASK', 'followup_task_upsert', 'FT-1', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T10:00:00Z', '2026-10-26T10:00:00Z');`,
    );
    await runMigrations(db);
    const rowsAfterReopen = await db.query<{ operation_id: string }>(
      `SELECT operation_id FROM sync_queue ORDER BY operation_id ASC;`,
    );
    expect(rowsAfterReopen.map((r) => r.operation_id)).toEqual(['OP-LEGACY-1', 'OP-V5-TASK']);

    await db.close();
  });

  it('H: upgrades populated v5 DB to v6 preserving tasks/queue and supporting document_verification_audit', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    for (const mig of SCHEMA_MIGRATIONS.filter((m) => m.version <= 5)) {
      await db.transaction(async () => {
        for (const stmt of mig.statements) {
          await db.execute(stmt);
        }
        if (mig.addColumns) {
          for (const col of mig.addColumns) {
            await db.execute(`ALTER TABLE "${col.table}" ADD COLUMN ${col.definition};`);
          }
        }
        await db.run(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, '2026-10-26T00:00:00Z');`,
          [mig.version, mig.name],
        );
      });
    }

    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 1, 1);`,
    );
    await db.run(
      `INSERT INTO household (household_id, house_no, village, asha_id, head_member_id, head_name, members_count)
       VALUES ('HH-1', '101', 'Amrapur', 'ASHA-096P', 'M-1', 'Rekha', 1);`,
    );
    await db.run(
      `INSERT INTO followup_task (
        task_id, household_id, member_id, asha_id, title, due_date, status, reason, created_at, updated_at, actor_id, version
      ) VALUES ('FT-EXISTING', 'HH-1', NULL, 'ASHA-096P', 'ANC Check', '2026-10-28', 'PENDING', 'Due', '2026-10-26T08:00:00Z', '2026-10-26T08:00:00Z', 'ASHA-096P', 1);`,
    );
    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-V5-KEEP', 'followup_note', 'FT-EXISTING', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T08:00:00Z', '2026-10-26T08:00:00Z');`,
    );

    await runMigrations(db);
    await validateCanonicalSchema(db);

    const tasks = await db.query<{ task_id: string }>(`SELECT task_id FROM followup_task;`);
    expect(tasks.map((t) => t.task_id)).toEqual(['FT-EXISTING']);

    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-V6-DOC', 'document_verification_audit', 'VO-1', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T12:00:00Z', '2026-10-26T12:00:00Z');`,
    );
    const queue = await db.query<{ operation_id: string }>(
      `SELECT operation_id FROM sync_queue ORDER BY operation_id ASC;`,
    );
    expect(queue.map((q) => q.operation_id)).toEqual(['OP-V5-KEEP', 'OP-V6-DOC']);

    await db.close();
  });

  it('I: upgrades populated v6 DB to v7 preserving prior rows and enabling geo/route sync ops', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    for (const mig of SCHEMA_MIGRATIONS.filter((m) => m.version <= 6)) {
      await db.transaction(async () => {
        for (const stmt of mig.statements) {
          await db.execute(stmt);
        }
        if (mig.addColumns) {
          for (const col of mig.addColumns) {
            await db.execute(`ALTER TABLE "${col.table}" ADD COLUMN ${col.definition};`);
          }
        }
        await db.run(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, '2026-10-26T00:00:00Z');`,
          [mig.version, mig.name],
        );
      });
    }

    await db.run(
      `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
       VALUES ('ASHA-096P', 'Sunaina Devi', '["Amrapur"]', 1, 1);`,
    );
    await db.run(
      `INSERT INTO household (household_id, house_no, village, asha_id, head_member_id, head_name, members_count)
       VALUES ('HH-1', '101', 'Amrapur', 'ASHA-096P', 'M-1', 'Rekha', 1);`,
    );
    await db.run(
      `INSERT INTO scanned_document (
        document_id, household_id, asha_id, image_rel_path, image_sha256, language_mode, processing_status, candidate_fields_json, created_at, updated_at
      ) VALUES ('DOC-V6', 'HH-1', 'ASHA-096P', 'DOC.jpg', 'abc', 'en', 'captured', '[]', '2026-10-26T08:00:00Z', '2026-10-26T08:00:00Z');`,
    );

    await runMigrations(db);
    await validateCanonicalSchema(db);

    const docs = await db.query<{ document_id: string }>(`SELECT document_id FROM scanned_document;`);
    expect(docs.map((d) => d.document_id)).toEqual(['DOC-V6']);

    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-V7-LOC', 'household_location_upsert', 'HH-1', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T12:00:00Z', '2026-10-26T12:00:00Z');`,
    );
    await db.run(
      `INSERT INTO sync_queue (
        operation_id, operation_type, entity_key, asha_id, payload_json,
        status, retry_count, created_at, updated_at
      ) VALUES ('OP-V7-RTE', 'route_plan_upsert', 'RT-1', 'ASHA-096P', '{}', 'pending', 0, '2026-10-26T12:05:00Z', '2026-10-26T12:05:00Z');`,
    );
    const q = await db.query<{ operation_id: string }>(`SELECT operation_id FROM sync_queue ORDER BY operation_id ASC;`);
    expect(q.map((r) => r.operation_id)).toEqual(['OP-V7-LOC', 'OP-V7-RTE']);

    await db.close();
  });

  it.skipIf(!HAS_PACKAGE)(
    'J (Phase 6 defect regression): hydrates NULL visit.explanation_json and member.data_quality_flags_json on upgraded DB even when last_evaluated_date matches operationalDateIso',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createRawTestDatabaseWithoutMigrations();
      await runMigrations(db);
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      // Simulate an upgraded V1 -> V2 database where new V2 columns are NULL for the same date
      await db.run(`UPDATE visit SET explanation_json = NULL, rule_version = NULL;`);
      await db.run(`UPDATE member SET data_quality_flags_json = NULL;`);

      const reimported = await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      expect(reimported.status).toBe('recalculated_for_date');

      const nullExplAfter = await db.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM visit WHERE explanation_json IS NULL;`,
      );
      const nullFlagsAfter = await db.query<{ c: number }>(
        `SELECT COUNT(*) AS c FROM member WHERE data_quality_flags_json IS NULL;`,
      );
      expect(Number(nullExplAfter[0].c)).toBe(0);
      expect(Number(nullFlagsAfter[0].c)).toBe(0);

      await db.close();
    },
    20_000,
  );
});
