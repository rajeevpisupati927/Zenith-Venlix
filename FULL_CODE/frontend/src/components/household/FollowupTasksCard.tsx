import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  FollowupTaskOut,
  FollowupTaskStatus,
  HouseholdMemberSummaryOut,
} from '../../types/domain';
import { PersistedReminderRecord } from '../../services/notifications/localReminderService';
import { Button, Card, EmptyState, ErrorState, Input } from '../common';

interface FollowupTasksCardProps {
  householdId?: string;
  members?: HouseholdMemberSummaryOut[];
  defaultDueDate: string;
  tasks: FollowupTaskOut[];
  reminders: Record<string, PersistedReminderRecord>;
  missedReminders: PersistedReminderRecord[];
  loading: boolean;
  error: string | null;
  canCreate?: boolean;
  onCreateTask?: (input: {
    householdId: string;
    memberId?: string | null;
    title: string;
    dueDate: string;
    reason: string;
    enableReminder?: boolean;
  }) => Promise<unknown>;
  onRescheduleTask: (input: {
    taskId: string;
    rescheduledDate: string;
    reason?: string;
  }) => Promise<unknown>;
  onCompleteTask: (input: { taskId: string; notes?: string }) => Promise<unknown>;
}

function statusBadgeClass(status: FollowupTaskStatus): string {
  if (status === 'OVERDUE') return 'ss-badge ss-badge-p1';
  if (status === 'COMPLETED') return 'ss-badge ss-badge-p2';
  if (status === 'RESCHEDULED') return 'ss-badge ss-badge-soft';
  return 'ss-badge ss-badge-p3';
}

function reminderLabel(rec?: PersistedReminderRecord): {
  text: string;
  cls: string;
  denied: boolean;
} | null {
  if (!rec) return null;
  if (rec.state === 'scheduled') {
    return { text: 'Reminder Scheduled (Local)', cls: 'ss-badge ss-badge-soft', denied: false };
  }
  if (rec.state === 'missed') {
    return { text: 'Missed / Past-Due Reminder', cls: 'ss-badge ss-badge-p1', denied: false };
  }
  if (rec.state === 'permission_denied') {
    return { text: 'Notification Permission Denied', cls: 'ss-badge ss-badge-p3', denied: true };
  }
  if (rec.state === 'cancelled') {
    return { text: 'Reminder Cancelled', cls: 'ss-badge ss-badge-neutral', denied: false };
  }
  return null;
}

export const FollowupTasksCard: React.FC<FollowupTasksCardProps> = ({
  householdId,
  members = [],
  defaultDueDate,
  tasks,
  reminders,
  missedReminders,
  loading,
  error,
  canCreate = true,
  onCreateTask,
  onRescheduleTask,
  onCompleteTask,
}) => {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [memberId, setMemberId] = useState('');
  const [reason, setReason] = useState('');
  const [enableReminder, setEnableReminder] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<string | null>(null);
  const [reschedDate, setReschedDate] = useState(defaultDueDate);
  const [reschedReason, setReschedReason] = useState('');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateTask || !householdId || !title.trim() || !reason.trim() || !dueDate.trim()) return;
    setSubmitting(true);
    setActionMsg(null);
    try {
      await onCreateTask({
        householdId,
        memberId: memberId || null,
        title: title.trim(),
        dueDate: dueDate.trim(),
        reason: reason.trim(),
        enableReminder,
      });
      setTitle('');
      setReason('');
      setMemberId('');
      setActionMsg({
        kind: 'ok',
        text: 'Follow-up task saved locally and queued for sync.',
      });
    } catch (err) {
      setActionMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to create follow-up task.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ fontSize: 17 }}>Follow-up Tasks & Local Reminders</h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
            Offline task tracking with local Android reminders. Reminders fire locally only when notification permission is granted.
          </p>
        </div>
        <span className="ss-badge ss-badge-neutral">{tasks.length} tasks</span>
      </div>

      {missedReminders.length > 0 && (
        <div
          role="alert"
          className="ss-neu-inset"
          style={{
            padding: '10px 12px',
            border: '1px solid var(--priority-1-border)',
            background: 'var(--priority-1-surface)',
            fontSize: 12.5,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertTriangle size={16} style={{ color: 'var(--priority-1-text)', flexShrink: 0 }} />
          <span>
            <strong>{missedReminders.length} missed / overdue follow-up reminder(s)</strong> surfaced on app resume. Complete or reschedule below.
          </span>
        </div>
      )}

      {error && <ErrorState title="Follow-up tasks error" message={error} />}
      {actionMsg && (
        <div
          role={actionMsg.kind === 'err' ? 'alert' : 'status'}
          className="ss-neu-inset"
          style={{
            padding: '8px 12px',
            fontSize: 12.5,
            color: actionMsg.kind === 'err' ? 'var(--priority-1-text)' : 'var(--text-heading)',
          }}
        >
          {actionMsg.text}
        </div>
      )}

      {canCreate && onCreateTask && householdId && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="ss-neu-inset"
          style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <strong style={{ fontSize: 13.5, color: 'var(--text-heading)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plus size={14} /> Schedule New Follow-up Task (Offline)
          </strong>
          <div className="ss-grid ss-grid-2" style={{ gap: 10 }}>
            <Input
              label="Task Title"
              placeholder="e.g. Repeat BP measurement"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label="Due Date (YYYY-MM-DD)"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
            <Input
              label="Reason / Context"
              placeholder="e.g. Missed scheduled checkup"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Member (Optional)</span>
              <select
                className="ss-input"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                <option value="">Entire Household</option>
                {members.map((m) => (
                  <option key={m.member_id} value={m.member_id}>
                    {m.name} ({m.member_id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={enableReminder}
                onChange={(e) => setEnableReminder(e.target.checked)}
              />
              Schedule local Android reminder (9:00 AM on due date)
            </label>
            <Button
              type="submit"
              size="sm"
              loading={submitting}
              disabled={!title.trim() || !reason.trim() || !dueDate.trim() || submitting}
              leftIcon={<Plus size={14} />}
            >
              Create Follow-up Task
            </Button>
          </div>
        </form>
      )}

      {!loading && tasks.length === 0 ? (
        <EmptyState
          title="No follow-up tasks scheduled"
          description="Create a follow-up task to track overdue revisits, reschedules, and offline reminders."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tasks.map((task) => {
            const rem = reminderLabel(reminders[task.task_id]);
            const isClosed = task.status === 'COMPLETED';
            const isReschedOpen = rescheduleTarget === task.task_id;
            return (
              <div
                key={task.task_id}
                className="ss-neu-inset"
                style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{task.title}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {task.reason}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className={statusBadgeClass(task.status)}>{task.status}</span>
                    {rem && (
                      <span className={rem.cls} style={{ fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {rem.denied ? <BellOff size={10.5} /> : <Bell size={10.5} />}
                        {rem.text}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} /> Due: {task.due_date}
                  </span>
                  {task.member_name && <span>Member: {task.member_name}</span>}
                  {task.rescheduled_date && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={12} /> Rescheduled: {task.rescheduled_date}
                    </span>
                  )}
                  <span>v{task.version}</span>
                </div>

                {!isClosed && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyTaskId === task.task_id}
                      leftIcon={<CheckCircle2 size={14} />}
                      onClick={async () => {
                        setBusyTaskId(task.task_id);
                        setActionMsg(null);
                        try {
                          await onCompleteTask({ taskId: task.task_id });
                        } catch (err) {
                          setActionMsg({
                            kind: 'err',
                            text: err instanceof Error ? err.message : 'Unable to complete task.',
                          });
                        } finally {
                          setBusyTaskId(null);
                        }
                      }}
                    >
                      Complete Task
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<RefreshCw size={14} />}
                      onClick={() => {
                        setRescheduleTarget(isReschedOpen ? null : task.task_id);
                        setReschedDate(task.due_date);
                        setReschedReason('');
                      }}
                    >
                      Reschedule
                    </Button>
                  </div>
                )}

                {isReschedOpen && !isClosed && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', paddingTop: 6 }}>
                    <Input
                      label="New Date"
                      type="date"
                      value={reschedDate}
                      onChange={(e) => setReschedDate(e.target.value)}
                    />
                    <Input
                      label="Reason (Optional)"
                      placeholder="Reschedule reason..."
                      value={reschedReason}
                      onChange={(e) => setReschedReason(e.target.value)}
                    />
                    <Button
                      size="sm"
                      loading={busyTaskId === task.task_id}
                      disabled={!reschedDate.trim() || busyTaskId === task.task_id}
                      onClick={async () => {
                        setBusyTaskId(task.task_id);
                        setActionMsg(null);
                        try {
                          await onRescheduleTask({
                            taskId: task.task_id,
                            rescheduledDate: reschedDate.trim(),
                            reason: reschedReason.trim() || undefined,
                          });
                          setRescheduleTarget(null);
                        } catch (err) {
                          setActionMsg({
                            kind: 'err',
                            text: err instanceof Error ? err.message : 'Unable to reschedule task.',
                          });
                        } finally {
                          setBusyTaskId(null);
                        }
                      }}
                    >
                      Confirm Reschedule
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
