import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuditEvent, cleanRegister } from '../../data_engine/cleaner';
import { hydrateRawRegisterRow } from '../../data_engine/loader';
import { enrichWithMappings } from '../../data_engine/mapping';
import {
  buildVisitExplanation,
  extractMemberDataQualityFlags,
  VIS_RULE_APPROVAL_STATUS,
  VIS_RULE_VERSION,
} from '../../data_engine/prioritizationExplain';
import { evaluateRegister } from '../../data_engine/rules';
import { parseVisMarkdown } from '../../data_engine/visParser';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import { createInMemoryTestDatabase } from '../sqliteDriver';
import { OfflineSyncEngine } from '../syncEngine';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('MedShield V2 Phase 1: Explainable Prioritization, Quality Flags & Follow-up Engine', () => {
  it.skipIf(!HAS_PACKAGE)(
    'generates deterministic explanations without changing P1/P2/P3 priorities or activating clinical approvals',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const visits = await dataSvc.getVisitList('ASHA-096P');
      expect(visits.items.length).toBeGreaterThan(0);

      for (const item of visits.items.slice(0, 15)) {
        expect([1, 2, 3]).toContain(item.priority);
        expect(item.explanation).toBeDefined();
        expect(item.explanation!.rule_id).toBe(item.rule_id);
        expect(item.explanation!.rule_version).toBe(VIS_RULE_VERSION);
        expect(item.explanation!.rule_approval_status).toBe('UNAPPROVED_DRAFT');
        expect(VIS_RULE_APPROVAL_STATUS).toBe('UNAPPROVED_DRAFT');
        expect(item.explanation!.requires_human_review).toBe(true);
        expect(item.explanation!.protocol_section_ids).toContain(item.source_section);
        expect(item.explanation!.source_record_ids.member_id).toBe(item.member_id);
        expect(item.explanation!.human_readable_explanation).toContain(item.due_item);
      }

      // Synthetic VIS edge check: explanation builds faithfully without mutating priorities
      const spec = parseVisMarkdown(pkg.vis_protocol.markdown, '09_VIS.md', true);
      const rawRow = hydrateRawRegisterRow({
        member_id: 'M-SYN-1',
        household_id: pkg.households[0].household_id,
        village: pkg.households[0].village,
        asha_id: pkg.households[0].asha_id,
        name: 'Test Pregnant',
        relation: 'Wife',
        sex: 'F',
        dob: '1999-01-01',
        pregnant: 'Y',
        lmp_date: '2026-02-01',
        edd: '2026-11-08',
        anc_visit_dates: '2026-05-01',
        last_anc_bp: '148/94',
        last_hb_gdl: '6.8',
      });
      const { cleanedRows } = cleanRegister([rawRow]);
      const enriched = enrichWithMappings(
        cleanedRows,
        pkg.households.map((h) => ({
          household_id: h.household_id,
          village: h.village,
          asha_id: h.asha_id,
          house_no: h.house_no,
          head_member_id: h.head_member_id,
          head_name: h.head_name,
          members_count: String(h.members_count),
        })),
        pkg.ashas.map((a) => ({
          asha_id: a.asha_id,
          asha_name: a.asha_name,
          villages: a.villages.join(';'),
          village_list: a.villages,
        })),
      );
      const evaluated = evaluateRegister(enriched, spec, '2026-10-26');
      expect(evaluated.length).toBeGreaterThan(0);
      const hrItem = evaluated.find((e) => e.due_item === 'HRP-followup')!;
      expect(hrItem.priority).toBe(1);
      const ex = buildVisitExplanation(hrItem, enriched[0], '2026-10-26');
      expect(ex.priority_category).toBe('P1_URGENT_HIGH_RISK');
      expect(ex.triggering_facts.some((f) => f.field === 'last_hb_gdl' && f.value === '6.8')).toBe(true);

      await db.close();
    },
    15_000,
  );

  it('extracts missing-date, invalid-date, conflicting-record, duplicate, and unverified data-quality flags separately from danger rules', () => {
    const anomalyRow = hydrateRawRegisterRow({
      member_id: 'M-ANOM-1',
      household_id: 'HH-001',
      village: 'Amrapur',
      asha_id: 'ASHA-096P',
      name: 'Anomaly Case',
      relation: 'Head',
      sex: 'M',
      dob: '2027-01-15',
      pregnant: 'Y',
      lmp_date: '',
      edd: '2026-09-01',
      child_vaccines: 'BCG:2026-05-01;bcg:2026-05-05;OPV-1',
      td_doses: 'Td-1:invalid-date',
      last_anc_bp: '0/0',
      ncd_condition: 'HTN',
      last_bp_check_date: '',
      last_bp_reading: '90/140',
    });

    const { cleanedRows, audit } = cleanRegister([anomalyRow]);
    const row = enrichWithMappings(
      cleanedRows,
      [
        {
          household_id: 'HH-001',
          village: 'Amrapur',
          asha_id: 'ASHA-096P',
          house_no: '10',
          head_member_id: 'M-ANOM-1',
          head_name: 'Anomaly Case',
          members_count: '1',
        },
      ],
      [
        {
          asha_id: 'ASHA-096P',
          asha_name: 'Sunaina Devi',
          villages: 'Amrapur',
          village_list: ['Amrapur'],
        },
      ],
    )[0];

    const flags = extractMemberDataQualityFlags(row, audit.events as AuditEvent[], '2026-10-26');
    const flagTypes = new Set(flags.map((f) => f.flag_type));

    expect(flagTypes.has('MISSING_REQUIRED_DATE')).toBe(true);
    expect(flagTypes.has('INVALID_DATE')).toBe(true);
    expect(flagTypes.has('CONFLICTING_RECORD')).toBe(true);
    expect(flagTypes.has('DUPLICATE_OPERATIONAL_RECORD')).toBe(true);
    expect(flagTypes.has('UNVERIFIED_VALUE')).toBe(true);
    expect(flags.every((f) => f.clinical_danger_override === false)).toBe(true);
  });

  it.skipIf(!HAS_PACKAGE)(
    'supports full follow-up task lifecycle, invalid transition rejection, timelines, duplicate guard, and v5 offline sync',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const hh = (await dataSvc.getHouseholds({ ashaId: 'ASHA-096P' })).households[0];
      const hhDetail = await dataSvc.getHousehold(hh.household_id);
      const memId = hhDetail.members[0].member_id;

      // 1. Create follow-up task due in the past relative to 2026-10-26 -> starts PENDING
      const created = await dataSvc.createFollowupTask({
        ashaId: 'ASHA-096P',
        householdId: hh.household_id,
        memberId: memId,
        sourceRecordId: 'ANC-DUE-TEST',
        title: 'Repeat BP and ANC check',
        dueDate: '2026-10-24',
        reason: 'Follow-up after missed ANC window',
      });
      expect(created.status).toBe('PENDING');
      expect(created.version).toBe(1);

      // Duplicate active task for same sourceRecordId must be rejected
      await expect(
        dataSvc.createFollowupTask({
          ashaId: 'ASHA-096P',
          householdId: hh.household_id,
          memberId: memId,
          sourceRecordId: 'ANC-DUE-TEST',
          dueDate: '2026-10-25',
          reason: 'Duplicate attempt',
        }),
      ).rejects.toThrow(/already exists/i);

      // 2. Overdue detection: PENDING (due 2026-10-24) on 2026-10-26 -> OVERDUE
      const overdue = await dataSvc.detectAndFlagOverdueTasks('ASHA-096P', '2026-10-26');
      expect(overdue).toHaveLength(1);
      expect(overdue[0].status).toBe('OVERDUE');
      expect(overdue[0].version).toBe(2);

      // 3. Reschedule: OVERDUE -> RESCHEDULED
      const resched = await dataSvc.rescheduleFollowupTask({
        taskId: created.task_id,
        ashaId: 'ASHA-096P',
        rescheduledDate: '2026-10-29',
        reason: 'Family traveling, rescheduled to Friday',
      });
      expect(resched.status).toBe('RESCHEDULED');
      expect(resched.rescheduled_date).toBe('2026-10-29');
      expect(resched.version).toBe(3);

      // 4. Complete: RESCHEDULED -> COMPLETED
      const completed = await dataSvc.completeFollowupTask({
        taskId: created.task_id,
        ashaId: 'ASHA-096P',
        notes: 'Completed during morning round',
      });
      expect(completed.status).toBe('COMPLETED');
      expect(completed.completed_at).toBeTruthy();
      expect(completed.version).toBe(4);

      // 5. Invalid transitions out of COMPLETED rejected
      await expect(
        dataSvc.rescheduleFollowupTask({
          taskId: created.task_id,
          ashaId: 'ASHA-096P',
          rescheduledDate: '2026-11-01',
        }),
      ).rejects.toThrow(/invalid task transition/i);
      await expect(
        dataSvc.completeFollowupTask({
          taskId: created.task_id,
          ashaId: 'ASHA-096P',
        }),
      ).rejects.toThrow(/invalid task transition/i);

      // 6. Household & member timelines include task lifecycle events + register milestones
      const hhTimeline = await dataSvc.getHouseholdTimeline(hh.household_id);
      const memTimeline = await dataSvc.getMemberTimeline(memId);
      const evTypes = memTimeline.map((e) => e.event_type);
      expect(evTypes).toContain('TASK_CREATED');
      expect(evTypes).toContain('TASK_OVERDUE');
      expect(evTypes).toContain('TASK_RESCHEDULED');
      expect(evTypes).toContain('TASK_COMPLETED');
      expect(hhTimeline.length).toBeGreaterThanOrEqual(memTimeline.length);

      // 7. Standalone care_event_record + sync cycle (including care_event.sync_status update)
      const standaloneEv = await dataSvc.recordCareEvent({
        ashaId: 'ASHA-096P',
        householdId: hh.household_id,
        memberId: memId,
        eventType: 'COUNSELING_GIVEN',
        eventPayload: { topic: 'IFA_SUPPLEMENTS' },
      });
      expect(standaloneEv.sync_status).toBe('pending_sync');

      const syncEngine = new OfflineSyncEngine();
      const pendingBefore = await syncEngine.listOperations('ASHA-096P', db);
      expect(pendingBefore.some((op) => op.operation_type === 'followup_task_upsert')).toBe(true);
      expect(pendingBefore.some((op) => op.operation_type === 'care_event_record')).toBe(true);

      // Simulate server conflict on first task op & acceptance on standalone care_event
      const syncOut = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'https://sync.chandrapuri.org',
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (url, init) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-v2' }), { status: 200 });
          }
          const reqBody = JSON.parse(String(init?.body)) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          const receipts = reqBody.operations.map((op) =>
            op.operation_id === pendingBefore[pendingBefore.length - 1].operation_id
              ? {
                  operation_id: op.operation_id,
                  operation_type: op.operation_type,
                  entity_key: op.entity_key,
                  status: 'conflict',
                  detail: 'Server conflict test',
                }
              : {
                  operation_id: op.operation_id,
                  operation_type: op.operation_type,
                  entity_key: op.entity_key,
                  status: 'accepted',
                  server_ack_id: `ACK-${op.operation_id}`,
                },
          );
          return new Response(
            JSON.stringify({
              server_time: '2026-10-26T12:00:00Z',
              asha_id: 'ASHA-096P',
              total_received: receipts.length,
              accepted_count: receipts.length - 1,
              duplicate_count: 0,
              conflict_count: 1,
              rejected_count: 0,
              receipts,
            }),
            { status: 200 },
          );
        },
      });
      expect(syncOut.attempted).toBe(true);
      expect(syncOut.summary.conflict).toBe(1);
      expect(syncOut.summary.synced).toBe(receiptsCountExpected(pendingBefore.length));

      const evAfterSync = await db.query<{ sync_status: string }>(
        `SELECT sync_status FROM care_event WHERE event_id = ?;`,
        [standaloneEv.event_id],
      );
      expect(evAfterSync[0].sync_status).toBe('synced');

      await db.close();
    },
    20_000,
  );
});

function receiptsCountExpected(total: number): number {
  return total - 1;
}
