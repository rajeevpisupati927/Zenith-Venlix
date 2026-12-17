/**
 * Offline Local Notifications & Reminder Scheduler (MedShield V2 Phase 2).
 *
 * Uses @capacitor/local-notifications on Android (zero network calls) and
 * @capacitor/preferences (Android SharedPreferences) to persist reminder IDs
 * and state across force-stop and device reboot.
 *
 * Truthfulness guarantee:
 * - Never claims a notification was delivered merely because it was scheduled.
 * - Never schedules reminders for COMPLETED tasks; cancels them immediately.
 * - Flags past-due tasks as 'missed' on app resume rather than failing silently.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications, LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { parseIsoEpochDay } from '../../data_engine/config';
import { FollowupTaskOut } from '../../types/domain';
import { getOperationalDateIso } from '../../utils/operationalDate';

export const REMINDER_CHANNEL_ID = 'medshield_followup_reminders';
const REMINDER_STORE_KEY = 'medshield_v2_reminder_registry_v1';

export type ReminderScheduleState =
  | 'scheduled'
  | 'missed'
  | 'cancelled'
  | 'permission_denied'
  | 'unsupported';

export interface PersistedReminderRecord {
  notificationId: number;
  taskId: string;
  ashaId: string;
  householdId: string;
  memberId: string | null;
  title: string;
  dueDate: string;
  scheduledForIso: string | null;
  state: ReminderScheduleState;
  updatedAt: string;
  lastError?: string;
}

export interface ReminderStorageDriver {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const capacitorStorageDriver: ReminderStorageDriver = {
  async getItem(key: string): Promise<string | null> {
    try {
      const { value } = await Preferences.get({ key });
      return value ?? null;
    } catch {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      await Preferences.set({ key, value });
    } catch {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    }
  },
};

/**
 * Deterministic positive 31-bit integer ID per task_id so duplicate calls replace
 * or target the exact same OS notification slot.
 */
export function stableNotificationId(taskId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < taskId.length; i += 1) {
    hash ^= taskId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = (hash >>> 0) % 2_000_000_000;
  return positive === 0 ? 1 : positive;
}

function buildTargetReminderDate(dueDateIso: string, now: Date = new Date()): Date | null {
  if (parseIsoEpochDay(dueDateIso) === null) return null;
  const [y, m, d] = dueDateIso.split('-').map((n) => Number.parseInt(n, 10));
  const morningTarget = new Date(y, m - 1, d, 9, 0, 0, 0);
  // If due today and 09:00 local has already passed, schedule 15 minutes from now within today.
  if (
    morningTarget.getTime() <= now.getTime() &&
    now.getFullYear() === y &&
    now.getMonth() === m - 1 &&
    now.getDate() === d
  ) {
    return new Date(now.getTime() + 15 * 60 * 1000);
  }
  return morningTarget;
}

export class LocalReminderManager {
  private readonly pluginOverride?: LocalNotificationsPlugin;
  private readonly storage: ReminderStorageDriver;
  private readonly isNativeOverride?: boolean;
  private channelInitialized = false;

  constructor(options?: {
    plugin?: LocalNotificationsPlugin;
    storage?: ReminderStorageDriver;
    isNative?: boolean;
  }) {
    this.pluginOverride = options?.plugin;
    this.storage = options?.storage ?? capacitorStorageDriver;
    this.isNativeOverride = options?.isNative;
  }

  private isNativePluginReady(): boolean {
    if (typeof this.isNativeOverride === 'boolean') {
      return this.isNativeOverride;
    }
    try {
      return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalNotifications');
    } catch {
      return false;
    }
  }

  private getPlugin(): LocalNotificationsPlugin {
    return this.pluginOverride ?? LocalNotifications;
  }

  async loadRegistry(): Promise<Record<string, PersistedReminderRecord>> {
    const raw = await this.storage.getItem(REMINDER_STORE_KEY);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, PersistedReminderRecord>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private async saveRegistry(reg: Record<string, PersistedReminderRecord>): Promise<void> {
    await this.storage.setItem(REMINDER_STORE_KEY, JSON.stringify(reg));
  }

  async getPermissionStatus(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
    if (!this.isNativePluginReady()) {
      return 'unsupported';
    }
    try {
      const status = await this.getPlugin().checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  private async ensurePermissionGranted(): Promise<'granted' | 'denied' | 'unsupported'> {
    if (!this.isNativePluginReady()) {
      return 'unsupported';
    }
    const plugin = this.getPlugin();
    try {
      const cur = await plugin.checkPermissions();
      if (cur.display === 'granted') {
        if (!this.channelInitialized) {
          await plugin
            .createChannel({
              id: REMINDER_CHANNEL_ID,
              name: 'MedShield Follow-up Reminders',
              description: 'Offline reminders for due and rescheduled household follow-up tasks',
              importance: 4,
              visibility: 1,
            })
            .catch(() => {
              // Channel creation is Android O+ only and non-fatal if already present
            });
          this.channelInitialized = true;
        }
        return 'granted';
      }
      if (cur.display === 'denied') {
        return 'denied';
      }
      const req = await plugin.requestPermissions();
      return req.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  async scheduleTaskReminder(
    task: FollowupTaskOut,
    operationalDateIso: string = getOperationalDateIso(),
    now: Date = new Date(),
  ): Promise<PersistedReminderRecord> {
    const notificationId = stableNotificationId(task.task_id);
    const registry = await this.loadRegistry();
    const nowIso = now.toISOString();

    if (task.status === 'COMPLETED') {
      return this.cancelTaskReminder(task.task_id);
    }

    const activeDate = task.rescheduled_date || task.due_date;

    // Past-due reminders are never scheduled into the past; flag them honestly as missed.
    if (activeDate < operationalDateIso) {
      if (this.isNativePluginReady()) {
        await this.getPlugin()
          .cancel({ notifications: [{ id: notificationId }] })
          .catch(() => {});
      }
      const missedRec: PersistedReminderRecord = {
        notificationId,
        taskId: task.task_id,
        ashaId: task.asha_id,
        householdId: task.household_id,
        memberId: task.member_id ?? null,
        title: task.title,
        dueDate: activeDate,
        scheduledForIso: null,
        state: 'missed',
        updatedAt: nowIso,
        lastError: `Due date ${activeDate} is before current operational date ${operationalDateIso}.`,
      };
      registry[task.task_id] = missedRec;
      await this.saveRegistry(registry);
      return missedRec;
    }

    if (!this.isNativePluginReady()) {
      const unsupportedRec: PersistedReminderRecord = {
        notificationId,
        taskId: task.task_id,
        ashaId: task.asha_id,
        householdId: task.household_id,
        memberId: task.member_id ?? null,
        title: task.title,
        dueDate: activeDate,
        scheduledForIso: null,
        state: 'unsupported',
        updatedAt: nowIso,
        lastError: 'Local OS notifications run only on the installed Android app.',
      };
      registry[task.task_id] = unsupportedRec;
      await this.saveRegistry(registry);
      return unsupportedRec;
    }

    const perm = await this.ensurePermissionGranted();
    if (perm !== 'granted') {
      const deniedRec: PersistedReminderRecord = {
        notificationId,
        taskId: task.task_id,
        ashaId: task.asha_id,
        householdId: task.household_id,
        memberId: task.member_id ?? null,
        title: task.title,
        dueDate: activeDate,
        scheduledForIso: null,
        state: 'permission_denied',
        updatedAt: nowIso,
        lastError: 'Android notification permission denied. Enable notifications in Android App Info to receive alerts.',
      };
      registry[task.task_id] = deniedRec;
      await this.saveRegistry(registry);
      return deniedRec;
    }

    const atDate = buildTargetReminderDate(activeDate, now);
    if (!atDate) {
      throw new Error(`Cannot schedule reminder: invalid due_date '${activeDate}'.`);
    }

    const plugin = this.getPlugin();
    // Cancel any existing slot before re-scheduling so reschedules replace cleanly without duplicates.
    await plugin.cancel({ notifications: [{ id: notificationId }] }).catch(() => {});

    await plugin.schedule({
      notifications: [
        {
          id: notificationId,
          title: `Follow-up Due: ${task.title}`,
          body: `Household ${task.household_id}${task.member_name ? ` · ${task.member_name}` : ''} — ${task.reason}`,
          channelId: REMINDER_CHANNEL_ID,
          schedule: {
            at: atDate,
            allowWhileIdle: true,
          },
          extra: {
            taskId: task.task_id,
            householdId: task.household_id,
            memberId: task.member_id ?? '',
          },
        },
      ],
    });

    const scheduledRec: PersistedReminderRecord = {
      notificationId,
      taskId: task.task_id,
      ashaId: task.asha_id,
      householdId: task.household_id,
      memberId: task.member_id ?? null,
      title: task.title,
      dueDate: activeDate,
      scheduledForIso: atDate.toISOString(),
      state: 'scheduled',
      updatedAt: nowIso,
    };
    registry[task.task_id] = scheduledRec;
    await this.saveRegistry(registry);
    return scheduledRec;
  }

  async cancelTaskReminder(taskId: string): Promise<PersistedReminderRecord> {
    const notificationId = stableNotificationId(taskId);
    const registry = await this.loadRegistry();
    const prev = registry[taskId];

    if (this.isNativePluginReady()) {
      await this.getPlugin()
        .cancel({ notifications: [{ id: notificationId }] })
        .catch(() => {});
    }

    const cancelled: PersistedReminderRecord = {
      notificationId,
      taskId,
      ashaId: prev?.ashaId ?? '',
      householdId: prev?.householdId ?? '',
      memberId: prev?.memberId ?? null,
      title: prev?.title ?? '',
      dueDate: prev?.dueDate ?? '',
      scheduledForIso: null,
      state: 'cancelled',
      updatedAt: new Date().toISOString(),
    };
    registry[taskId] = cancelled;
    await this.saveRegistry(registry);
    return cancelled;
  }

  /**
   * Reconciles OS pending notifications & persisted registry against current tasks
   * after app restart, completion, or reschedule without creating duplicates.
   */
  async reconcileTasks(
    tasks: FollowupTaskOut[],
    operationalDateIso: string = getOperationalDateIso(),
    now: Date = new Date(),
  ): Promise<Record<string, PersistedReminderRecord>> {
    const registry = await this.loadRegistry();
    const pendingOsIds = new Set<number>();

    if (this.isNativePluginReady()) {
      try {
        const pending = await this.getPlugin().getPending();
        for (const n of pending.notifications ?? []) {
          pendingOsIds.add(n.id);
        }
      } catch {
        // Ignore getPending error and fall back to persisted state
      }
    }

    const taskIdsSeen = new Set<string>();
    for (const task of tasks) {
      taskIdsSeen.add(task.task_id);
      const existing = registry[task.task_id];

      if (task.status === 'COMPLETED') {
        if (
          (existing && existing.state !== 'cancelled') ||
          pendingOsIds.has(stableNotificationId(task.task_id))
        ) {
          await this.cancelTaskReminder(task.task_id);
        }
        continue;
      }

      const activeDate = task.rescheduled_date || task.due_date;
      if (activeDate < operationalDateIso) {
        if (!existing || existing.state !== 'missed' || existing.dueDate !== activeDate) {
          await this.scheduleTaskReminder(task, operationalDateIso, now);
        }
        continue;
      }

      // Only reschedule missing/outdated active reminders to avoid duplicating OS notifications.
      const needsSchedule =
        !existing ||
        existing.dueDate !== activeDate ||
        (existing.state === 'scheduled' &&
          this.isNativePluginReady() &&
          pendingOsIds.size >= 0 &&
          !pendingOsIds.has(stableNotificationId(task.task_id))) ||
        existing.state === 'missed';

      if (needsSchedule) {
        await this.scheduleTaskReminder(task, operationalDateIso, now);
      }
    }

    // Cancel any orphaned reminders for tasks no longer present
    for (const [tid, rec] of Object.entries(registry)) {
      if (!taskIdsSeen.has(tid) && rec.state === 'scheduled') {
        await this.cancelTaskReminder(tid);
      }
    }

    return this.loadRegistry();
  }
}

export const localReminderManager = new LocalReminderManager();
