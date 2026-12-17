import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type {
  LocalNotificationsPlugin,
  PendingLocalNotificationSchema,
} from '@capacitor/local-notifications';
import { DataQualityFlagsPanel } from '../../components/dashboard/DataQualityFlagsPanel';
import { VisitExplanationPanel } from '../../components/dashboard/VisitExplanationPanel';
import { CareTimelineCard } from '../../components/household/CareTimelineCard';
import { FollowupTasksCard } from '../../components/household/FollowupTasksCard';
import { OfflineDataAdapter } from '../../services/data/dataAdapter';
import {
  LocalReminderManager,
  ReminderStorageDriver,
  stableNotificationId,
} from '../../services/notifications/localReminderService';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import { createInMemoryTestDatabase } from '../sqliteDriver';
import { FollowupTaskOut } from '../../types/domain';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

function createMemoryReminderStorage(): ReminderStorageDriver {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
  };
}

function createFakeLocalNotificationsPlugin(perm: 'granted' | 'denied' = 'granted') {
  const scheduled = new Map<number, PendingLocalNotificationSchema>();
  let scheduleCalls = 0;
  let cancelCalls = 0;

  const plugin = {
    async checkPermissions() {
      return { display: perm };
    },
    async requestPermissions() {
      return { display: perm };
    },
    async createChannel() {},
    async schedule(options: { notifications: Array<PendingLocalNotificationSchema & Record<string, unknown>> }) {
      scheduleCalls += 1;
      for (const n of options.notifications) {
        scheduled.set(n.id, n);
      }
      return { notifications: options.notifications.map((n) => ({ id: n.id })) };
    },
    async cancel(options: { notifications: Array<{ id: number }> }) {
      cancelCalls += 1;
      for (const n of options.notifications) {
        scheduled.delete(n.id);
      }
    },
    async getPending() {
      return { notifications: Array.from(scheduled.values()) };
    },
  } as unknown as LocalNotificationsPlugin;

  return {
    plugin,
    scheduled,
    getCounts: () => ({ scheduleCalls, cancelCalls }),
  };
}

describe('MedShield V2 Phase 2: Explainability UI, Follow-up UI & Offline Local Notifications', () => {
  it('schedules, reschedules, reconciles on restart, cancels completed tasks, and handles missed/denied permissions honestly', async () => {
    const storage = createMemoryReminderStorage();
    const fakeOs = createFakeLocalNotificationsPlugin('granted');
    const mgr = new LocalReminderManager({
      plugin: fakeOs.plugin,
      storage,
      isNative: true,
    });

    const baseTask: FollowupTaskOut = {
      task_id: 'FT-HH1-100',
      household_id: 'HH-1',
      member_id: 'M-1',
      member_name: 'Rekha',
      asha_id: 'ASHA-096P',
      source_record_id: 'M-1::ANC-3',
      title: 'ANC-3 Follow-up',
      due_date: '2026-10-28',
      status: 'PENDING',
      reason: 'Scheduled checkup',
      created_at: '2026-10-26T08:00:00Z',
      updated_at: '2026-10-26T08:00:00Z',
      completed_at: null,
      rescheduled_date: null,
      reschedule_reason: null,
      actor_id: 'ASHA-096P',
      version: 1,
    };

    // 1. Schedule future reminder
    const rec1 = await mgr.scheduleTaskReminder(baseTask, '2026-10-26', new Date('2026-10-26T08:00:00Z'));
    expect(rec1.state).toBe('scheduled');
    expect(rec1.notificationId).toBe(stableNotificationId(baseTask.task_id));
    expect(fakeOs.scheduled.size).toBe(1);

    // 2. Reconciliation across simulated restart must NOT duplicate OS notifications
    const mgrAfterRestart = new LocalReminderManager({
      plugin: fakeOs.plugin,
      storage,
      isNative: true,
    });
    const beforeReconcileCalls = fakeOs.getCounts().scheduleCalls;
    await mgrAfterRestart.reconcileTasks([baseTask], '2026-10-26', new Date('2026-10-26T10:00:00Z'));
    expect(fakeOs.getCounts().scheduleCalls).toBe(beforeReconcileCalls);
    expect(fakeOs.scheduled.size).toBe(1);

    // 3. Reschedule replaces old reminder slot cleanly
    const reschedTask: FollowupTaskOut = {
      ...baseTask,
      due_date: '2026-10-30',
      rescheduled_date: '2026-10-30',
      status: 'RESCHEDULED',
      version: 2,
    };
    const rec2 = await mgrAfterRestart.scheduleTaskReminder(
      reschedTask,
      '2026-10-26',
      new Date('2026-10-26T11:00:00Z'),
    );
    expect(rec2.state).toBe('scheduled');
    expect(rec2.dueDate).toBe('2026-10-30');
    expect(fakeOs.scheduled.size).toBe(1);

    // 4. Missed / overdue detection when app resumes on 2026-11-02
    const overdueTask: FollowupTaskOut = {
      ...reschedTask,
      status: 'OVERDUE',
      version: 3,
    };
    const regMissed = await mgrAfterRestart.reconcileTasks(
      [overdueTask],
      '2026-11-02',
      new Date('2026-11-02T09:00:00Z'),
    );
    expect(regMissed[baseTask.task_id].state).toBe('missed');
    expect(fakeOs.scheduled.size).toBe(0);

    // 5. Completing task cancels notification & keeps it cancelled on reconcile
    const completedTask: FollowupTaskOut = {
      ...overdueTask,
      status: 'COMPLETED',
      completed_at: '2026-11-02T10:00:00Z',
      version: 4,
    };
    const regDone = await mgrAfterRestart.reconcileTasks([completedTask], '2026-11-02');
    expect(regDone[baseTask.task_id].state).toBe('cancelled');
    expect(fakeOs.scheduled.size).toBe(0);

    // 6. Denied permission handled gracefully without crashing or claiming scheduled
    const deniedOs = createFakeLocalNotificationsPlugin('denied');
    const deniedMgr = new LocalReminderManager({
      plugin: deniedOs.plugin,
      storage: createMemoryReminderStorage(),
      isNative: true,
    });
    const deniedRec = await deniedMgr.scheduleTaskReminder(
      baseTask,
      '2026-10-26',
      new Date('2026-10-26T08:00:00Z'),
    );
    expect(deniedRec.state).toBe('permission_denied');
    expect(deniedOs.scheduled.size).toBe(0);
  });

  it('renders VisitExplanationPanel, DataQualityFlagsPanel, FollowupTasksCard, and CareTimelineCard accurately without falsifying approvals', () => {
    const expHtml = renderToStaticMarkup(
      React.createElement(VisitExplanationPanel, {
        explanation: {
          priority_category: 'P1_URGENT_HIGH_RISK',
          rule_id: 'VIS-2.3:HRP-followup',
          rule_version: 'VIS-1.0',
          rule_approval_status: 'UNAPPROVED_DRAFT',
          requires_human_review: true,
          human_readable_explanation:
            'HRP-followup is due today (2026-10-26) under VIS-2.3. Clinician/ASHA review required.',
          triggering_facts: [
            {
              field: 'last_hb_gdl',
              label: 'Last Hb (g/dL)',
              value: '6.8',
              source_column: 'last_hb_gdl',
            },
          ],
          source_record_ids: {
            member_id: 'M-10',
            household_id: 'HH-5',
            asha_id: 'ASHA-096P',
            visit_key: 'M-10::HRP-followup',
          },
          protocol_section_ids: ['VIS-2.3'],
          evaluation_timestamp: '2026-10-26T00:00:00Z',
        },
      }),
    );
    expect(expHtml).toContain('UNAPPROVED_DRAFT');
    expect(expHtml).toContain('Human Review Required');
    expect(expHtml).toContain('P1_URGENT_HIGH_RISK');
    expect(expHtml).toContain('Last Hb (g/dL):');

    const flagsHtml = renderToStaticMarkup(
      React.createElement(DataQualityFlagsPanel, {
        flags: [
          {
            flag_type: 'INVALID_DATE',
            field: 'td_doses',
            severity: 'warning',
            message: 'Invalid date preserved as diagnostic warning',
            raw_value: 'Td-1:99-99-9999',
            source_record_id: 'M-10',
            clinical_danger_override: false,
          },
        ],
      }),
    );
    expect(flagsHtml).toContain('INVALID_DATE');
    expect(flagsHtml).toContain('Operational Validation Only');
    expect(flagsHtml).toContain('Td-1:99-99-9999');

    const tasksHtml = renderToStaticMarkup(
      React.createElement(FollowupTasksCard, {
        householdId: 'HH-5',
        defaultDueDate: '2026-10-26',
        tasks: [
          {
            task_id: 'FT-1',
            household_id: 'HH-5',
            member_id: 'M-10',
            member_name: 'Sita',
            asha_id: 'ASHA-096P',
            source_record_id: 'M-10::HRP-followup',
            title: 'Repeat BP Check',
            due_date: '2026-10-24',
            status: 'OVERDUE',
            reason: 'Missed revisit',
            created_at: '2026-10-23T08:00:00Z',
            updated_at: '2026-10-26T08:00:00Z',
            completed_at: null,
            rescheduled_date: null,
            actor_id: 'ASHA-096P',
            version: 2,
          },
        ],
        reminders: {
          'FT-1': {
            notificationId: 42,
            taskId: 'FT-1',
            ashaId: 'ASHA-096P',
            householdId: 'HH-5',
            memberId: 'M-10',
            title: 'Repeat BP Check',
            dueDate: '2026-10-24',
            scheduledForIso: null,
            state: 'missed',
            updatedAt: '2026-10-26T08:00:00Z',
          },
        },
        missedReminders: [
          {
            notificationId: 42,
            taskId: 'FT-1',
            ashaId: 'ASHA-096P',
            householdId: 'HH-5',
            memberId: 'M-10',
            title: 'Repeat BP Check',
            dueDate: '2026-10-24',
            scheduledForIso: null,
            state: 'missed',
            updatedAt: '2026-10-26T08:00:00Z',
          },
        ],
        loading: false,
        error: null,
        onRescheduleTask: async () => {},
        onCompleteTask: async () => {},
      }),
    );
    expect(tasksHtml).toContain('missed / overdue follow-up reminder(s)');
    expect(tasksHtml).toContain('Missed / Past-Due Reminder');
    expect(tasksHtml).toContain('Repeat BP Check');

    const timelineHtml = renderToStaticMarkup(
      React.createElement(CareTimelineCard, {
        events: [
          {
            id: 'CE-1',
            source_kind: 'care_event',
            event_type: 'TASK_RESCHEDULED',
            title: 'TASK RESCHEDULED',
            occurred_at: '2026-10-26T10:00:00Z',
            household_id: 'HH-5',
            member_id: 'M-10',
            actor_id: 'ASHA-096P',
            sync_status: 'pending_sync',
            details: { rescheduled_date: '2026-10-29' },
          },
        ],
        loading: false,
        error: null,
      }),
    );
    expect(timelineHtml).toContain('TASK_RESCHEDULED');
    expect(timelineHtml).toContain('pending_sync');
  });

  it.skipIf(!HAS_PACKAGE)(
    'persists Phase 2 task + reminder + timeline workflow across service instances in SQLite',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const adapter = new OfflineDataAdapter();
      expect(adapter.sourceMode).toBe('offline_sqlite');

      const visits = await dataSvc.getVisitList('ASHA-096P');
      const first = visits.items[0];
      expect(first.explanation?.rule_version).toBe('VIS-1.0');

      const created = await dataSvc.createFollowupTask({
        ashaId: 'ASHA-096P',
        householdId: first.household_id,
        memberId: first.member_id,
        title: `Follow up ${first.due_item}`,
        dueDate: '2026-10-27',
        reason: 'Verify visit in person',
      });
      const fakeOs = createFakeLocalNotificationsPlugin('granted');
      const mgr = new LocalReminderManager({
        plugin: fakeOs.plugin,
        storage: createMemoryReminderStorage(),
        isNative: true,
      });
      await mgr.scheduleTaskReminder(created, '2026-10-26');
      expect(fakeOs.scheduled.size).toBe(1);

      const completed = await dataSvc.completeFollowupTask({
        taskId: created.task_id,
        ashaId: 'ASHA-096P',
      });
      await mgr.reconcileTasks([completed], '2026-10-26');
      expect(fakeOs.scheduled.size).toBe(0);

      // Re-instantiating OfflineSqliteDataService over the same persistent SQLite DB sees saved timeline
      const dataSvcReopened = new OfflineSqliteDataService(db, () => '2026-10-26');
      const memTimeline = await dataSvcReopened.getMemberTimeline(first.member_id);
      expect(memTimeline.some((e) => e.event_type === 'TASK_COMPLETED')).toBe(true);

      await db.close();
    },
    15_000,
  );
});
