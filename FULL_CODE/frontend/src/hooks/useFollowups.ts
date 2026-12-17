import { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { dataService } from '../services/data/dataService';
import {
  localReminderManager,
  PersistedReminderRecord,
} from '../services/notifications/localReminderService';
import { FollowupTaskOut, FollowupTaskStatus, TimelineEntryOut } from '../types/domain';
import { useDataMode } from './useDataMode';
import { useOperationalDate } from './useOperationalDate';

export function useFollowupTasks(params: {
  ashaId?: string;
  householdId?: string;
  status?: FollowupTaskStatus;
}) {
  const { mode, isOfflineSqlite } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const [tasks, setTasks] = useState<FollowupTaskOut[]>([]);
  const [reminders, setReminders] = useState<Record<string, PersistedReminderRecord>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ashaId = params.ashaId;
  const householdId = params.householdId;
  const status = params.status;

  const refresh = useCallback(async () => {
    if (!ashaId || !isOfflineSqlite) {
      setTasks([]);
      setReminders({});
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await dataService.detectAndFlagOverdueTasks(ashaId);
      const list = await dataService.getFollowupTasks({ ashaId, householdId, status });
      setTasks(list);
      const reg = await localReminderManager.reconcileTasks(list, operationalDate);
      setReminders(reg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load follow-up tasks.');
    } finally {
      setLoading(false);
    }
  }, [ashaId, householdId, status, mode, isOfflineSqlite, operationalDate]);

  useEffect(() => {
    void refresh();
    const unsub = dataService.subscribeLocalMutations(() => {
      void refresh();
    });
    const appListenerPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void refresh();
      }
    }).catch(() => null);

    return () => {
      unsub();
      void appListenerPromise.then((h) => h?.remove?.());
    };
  }, [refresh]);

  const createTask = useCallback(
    async (input: {
      householdId: string;
      memberId?: string | null;
      sourceRecordId?: string | null;
      title?: string;
      dueDate: string;
      reason: string;
      enableReminder?: boolean;
    }) => {
      if (!ashaId) throw new Error('ASHA session required to create follow-up task.');
      const task = await dataService.createFollowupTask({
        ashaId,
        householdId: input.householdId,
        memberId: input.memberId,
        sourceRecordId: input.sourceRecordId,
        title: input.title,
        dueDate: input.dueDate,
        reason: input.reason,
      });
      if (input.enableReminder !== false) {
        await localReminderManager.scheduleTaskReminder(task, operationalDate);
      }
      await refresh();
      return task;
    },
    [ashaId, operationalDate, refresh],
  );

  const rescheduleTask = useCallback(
    async (input: { taskId: string; rescheduledDate: string; reason?: string }) => {
      if (!ashaId) throw new Error('ASHA session required to reschedule task.');
      const updated = await dataService.rescheduleFollowupTask({
        taskId: input.taskId,
        ashaId,
        rescheduledDate: input.rescheduledDate,
        reason: input.reason,
      });
      await localReminderManager.scheduleTaskReminder(updated, operationalDate);
      await refresh();
      return updated;
    },
    [ashaId, operationalDate, refresh],
  );

  const completeTask = useCallback(
    async (input: { taskId: string; notes?: string }) => {
      if (!ashaId) throw new Error('ASHA session required to complete task.');
      const updated = await dataService.completeFollowupTask({
        taskId: input.taskId,
        ashaId,
        notes: input.notes,
      });
      await localReminderManager.cancelTaskReminder(input.taskId);
      await refresh();
      return updated;
    },
    [ashaId, refresh],
  );

  const missedReminders = Object.values(reminders).filter(
    (r) =>
      r.state === 'missed' &&
      tasks.some((t) => t.task_id === r.taskId && t.status !== 'COMPLETED'),
  );

  return {
    tasks,
    reminders,
    missedReminders,
    loading,
    error,
    refresh,
    createTask,
    rescheduleTask,
    completeTask,
  };
}

export function useCareTimeline(params: { householdId?: string; memberId?: string | null }) {
  const { mode, isOfflineSqlite } = useDataMode();
  const [events, setEvents] = useState<TimelineEntryOut[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const householdId = params.householdId;
  const memberId = params.memberId ?? undefined;

  const refresh = useCallback(async () => {
    if (!isOfflineSqlite || (!householdId && !memberId)) {
      setEvents([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = memberId
        ? await dataService.getMemberTimeline(memberId)
        : await dataService.getHouseholdTimeline(householdId!);
      setEvents(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load care timeline.');
    } finally {
      setLoading(false);
    }
  }, [householdId, memberId, mode, isOfflineSqlite]);

  useEffect(() => {
    void refresh();
    return dataService.subscribeLocalMutations(() => {
      void refresh();
    });
  }, [refresh]);

  return { events, loading, error, refresh };
}
