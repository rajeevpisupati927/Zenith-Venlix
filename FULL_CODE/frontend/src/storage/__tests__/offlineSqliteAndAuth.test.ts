import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NativePluginAIAdapter } from '../../services/ai/aiAdapter';
import {
  isSessionValid,
  OfflineSqliteAuthAdapter,
} from '../../services/auth/offlineAuthAdapter';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import { createInMemoryTestDatabase } from '../sqliteDriver';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('Offline SQLite Pipeline, Persistence & Offline Auth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.skipIf(!HAS_PACKAGE)(
    'imports versioned data_package.v1.json into SQLite, persists visit completions & alert acks, and enforces offline PBKDF2 auth',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      expect(pkg.contains_credentials).toBe(false);
      expect(pkg.counts).toEqual({
        ashas: 5,
        households: 500,
        members: 2234,
        expected_visit_items: 346,
      });

      const db = await createInMemoryTestDatabase();
      const firstImport = await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      expect(firstImport.status).toBe('imported');
      expect(firstImport.evaluated_date).toBe('2026-10-26');
      expect(firstImport.counts).toEqual({
        ashas: 5,
        households: 500,
        members: 2234,
        visits: 346,
      });

      // Second import with identical checksum and same date must skip overwrite
      const secondImport = await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      expect(secondImport.status).toBe('already_up_to_date');

      let activeDate = '2026-10-26';
      const dataSvc = new OfflineSqliteDataService(db, () => activeDate);
      const health = await dataSvc.getHealth();
      expect(health.status).toBe('ok');
      expect(health.offline).toBe(true);
      expect(health.reference_date).toBe('2026-10-26');
      expect(health.counts.visit_list_items).toBe(346);

      const pkgStatus = await dataSvc.getPackageStatus();
      expect(pkgStatus.integrity_ok).toBe(true);
      expect(pkgStatus.package_version).toBe(pkg.package_version);

      // Stub web storage for session persistence assertions
      const localStore = new Map<string, string>();
      const sessionStore = new Map<string, string>();
      vi.stubGlobal('window', {
        location: { hostname: 'localhost' },
        localStorage: {
          getItem: (k: string) => localStore.get(k) ?? null,
          setItem: (k: string, v: string) => localStore.set(k, v),
          removeItem: (k: string) => localStore.delete(k),
        },
        sessionStorage: {
          getItem: (k: string) => sessionStore.get(k) ?? null,
          setItem: (k: string, v: string) => sessionStore.set(k, v),
          removeItem: (k: string) => sessionStore.delete(k),
        },
      });

      const auth = new OfflineSqliteAuthAdapter(db);

      // 1. Unprovisioned ASHA cannot sign in
      await expect(
        auth.login({ identifier: 'ASHA-096P', password: 'test-password-123', rememberMe: true }),
      ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_PROVISIONED' });

      // 2. Provisioning rejects wrong ASHA Name
      await expect(
        auth.provisionAccount({
          ashaId: 'ASHA-096P',
          ashaName: 'Wrong Name',
          password: 'test-password-123',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

      // 3. Provisioning succeeds with matching ASHA ID + Name, storing salted hash (never plaintext)
      const syntheticPass = 'FieldTest#2026';
      const prov = await auth.provisionAccount({
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        password: syntheticPass,
      });
      expect(prov.ashaId).toBe('ASHA-096P');

      const rawCredRows = await db.query<{ password_hash: string; password_salt: string }>(
        `SELECT password_hash, password_salt FROM asha_credentials WHERE asha_id = 'ASHA-096P';`,
      );
      expect(rawCredRows).toHaveLength(1);
      expect(rawCredRows[0].password_hash).not.toContain(syntheticPass);
      expect(rawCredRows[0].password_hash.length).toBe(64);
      expect(rawCredRows[0].password_salt.length).toBe(32);

      // 4. Wrong password fails
      await expect(
        auth.login({ identifier: 'ASHA-096P', password: 'WrongPassword!', rememberMe: true }),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

      // 5. Correct password succeeds & restores session
      const session = await auth.login({
        identifier: 'asha-096p',
        password: syntheticPass,
        rememberMe: true,
      });
      expect(session.source).toBe('offline_sqlite');
      expect(session.user.ashaId).toBe('ASHA-096P');
      expect(isSessionValid(session)).toBe(true);
      expect(auth.restoreSession()?.user.ashaId).toBe('ASHA-096P');

      // 6. Expired session is rejected
      expect(
        isSessionValid({
          ...session,
          expiresAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      ).toBe(false);

      // 7. Visit list retrieval, household & member queries, and persistent visit completion
      const visitsBefore = await dataSvc.getVisitList('ASHA-096P');
      expect(visitsBefore.total_items).toBeGreaterThan(0);
      expect(visitsBefore.completed_items_count).toBe(0);

      const target = visitsBefore.items[0];
      const completion = await dataSvc.completeVisit({
        memberId: target.member_id,
        dueItem: target.due_item,
        ashaId: 'ASHA-096P',
        notes: 'Completed offline during audit',
      });
      expect(completion.member_id).toBe(target.member_id);

      // Duplicate completion protection
      await expect(
        dataSvc.completeVisit({
          memberId: target.member_id,
          dueItem: target.due_item,
          ashaId: 'ASHA-096P',
        }),
      ).rejects.toThrow(/already completed/i);

      const visitsAfter = await dataSvc.getVisitList('ASHA-096P');
      expect(visitsAfter.total_items).toBe(visitsBefore.total_items - 1);
      expect(visitsAfter.completed_items_count).toBe(1);

      // Re-importing same package must NOT wipe visit_completion or asha_credentials
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      const visitsPostReimport = await dataSvc.getVisitList('ASHA-096P');
      expect(visitsPostReimport.completed_items_count).toBe(1);

      // 7b. Dynamic date rollover recalculates VIS statuses/priorities & age_days while preserving completions
      const memberBefore = await dataSvc.getMember(target.member_id);
      const ageBefore = memberBefore.member.age_days!;

      activeDate = '2026-12-16';
      const visitsOnNewDate = await dataSvc.getVisitList('ASHA-096P');
      expect(visitsOnNewDate.reference_date).toBe('2026-12-16');
      expect(visitsOnNewDate.completed_items_count).toBe(1);
      expect(visitsOnNewDate.total_items).not.toBe(visitsAfter.total_items);

      const memberAfter = await dataSvc.getMember(target.member_id);
      expect(memberAfter.reference_date).toBe('2026-12-16');
      expect(memberAfter.member.age_days).toBe(ageBefore + 51);

      // 8. Household & Member context
      const hhs = await dataSvc.getHouseholds({ ashaId: 'ASHA-096P' });
      expect(hhs.total).toBeGreaterThan(0);
      const hhDetail = await dataSvc.getHousehold(target.household_id);
      expect(hhDetail.household.household_id).toBe(target.household_id);
      const memberCtx = await dataSvc.getMemberContextForAI(target.member_id);
      expect(memberCtx.member.member_id).toBe(target.member_id);

      // 9. Persistent alert acknowledgement
      const alertsBefore = await dataSvc.getEscalationAlerts('ASHA-096P');
      expect(alertsBefore.items.length).toBeGreaterThan(0);
      const firstAlert = alertsBefore.items[0];
      await dataSvc.updateAlertStatus({
        alert: firstAlert,
        ashaId: 'ASHA-096P',
        nextStatus: 'acknowledged',
      });
      const alertsAfter = await dataSvc.getEscalationAlerts('ASHA-096P');
      const updated = alertsAfter.items.find((a) => a.id === firstAlert.id);
      expect(updated?.status).toBe('acknowledged');

      // 10. Logout clears session
      await auth.logout();
      expect(auth.restoreSession()).toBeNull();
      await db.close();
    },
    15_000,
  );

  it('NativePluginAIAdapter reports PENDING honestly without fabricating LLM output', async () => {
    const ai = new NativePluginAIAdapter();
    const health = await ai.getHealth();
    expect(health.status).toBe('pending_native_ai');
    expect(health.offline).toBe(true);

    await expect(ai.askQuestion({ question_text: '3rd ANC kab hota hai?' })).rejects.toThrow(
      /PENDING/i,
    );
    await expect(ai.getSection('ANC-1.2')).rejects.toThrow(/PENDING/i);
  });
});
