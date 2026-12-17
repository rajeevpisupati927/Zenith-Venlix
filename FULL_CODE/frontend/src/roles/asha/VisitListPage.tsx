import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Filter, Plus, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFollowupTasks } from '../../hooks/useFollowups';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useVisits } from '../../hooks/useVisits';
import { useDataMode } from '../../hooks/useDataMode';
import { dataService } from '../../services/data/dataService';
import { VisitItemOut, VisitPriority, VisitStatus } from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  Modal,
  PriorityBadge,
  StatusBadge,
  VoiceNoteControl,
} from '../../components/common';
import { VisitCard } from '../../components/dashboard/VisitCard';
import { VisitExplanationPanel } from '../../components/dashboard/VisitExplanationPanel';
import { FollowupTasksCard } from '../../components/household/FollowupTasksCard';

export const VisitListPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOfflineSqlite } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const ashaId = user?.ashaId;

  const {
    tasks: followupTasks,
    reminders: taskReminders,
    missedReminders,
    loading: tasksLoading,
    error: tasksError,
    createTask,
    rescheduleTask,
    completeTask,
  } = useFollowupTasks({ ashaId });
  const [showFollowupsPanel, setShowFollowupsPanel] = useState(false);
  const [quickTaskDueDate, setQuickTaskDueDate] = useState(operationalDate);
  const [quickTaskReason, setQuickTaskReason] = useState('');
  const [creatingQuickTask, setCreatingQuickTask] = useState(false);

  const [viewMode, setViewMode] = useState<'pending' | 'completed'>('pending');
  const [priorityFilter, setPriorityFilter] = useState<VisitPriority | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<VisitStatus | undefined>(undefined);
  const [villageFilter, setVillageFilter] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVisit, setSelectedVisit] = useState<VisitItemOut | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [completing, setCompleting] = useState(false);
  const [completionFeedback, setCompletionFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const { data, loading, error, refetch } = useVisits(ashaId, {
    priority: priorityFilter,
    status: statusFilter,
    village: villageFilter,
  });

  const filteredItems = useMemo(() => {
    const items =
      viewMode === 'completed' ? (data?.completed_items ?? []) : (data?.items ?? []);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.member_name.toLowerCase().includes(q) ||
        item.member_id.toLowerCase().includes(q) ||
        item.due_item.toLowerCase().includes(q) ||
        item.house_no.toLowerCase().includes(q) ||
        item.household_id.toLowerCase().includes(q) ||
        item.village.toLowerCase().includes(q),
    );
  }, [data?.items, data?.completed_items, viewMode, searchQuery]);

  const handleCompleteSelectedVisit = async () => {
    if (!selectedVisit || !ashaId || completing) return;
    setCompleting(true);
    setCompletionFeedback(null);
    try {
      const result = await dataService.completeVisit({
        memberId: selectedVisit.member_id,
        dueItem: selectedVisit.due_item,
        ashaId,
        notes: completionNotes,
      });
      setSelectedVisit({
        ...selectedVisit,
        completed_at: result.completed_at,
        completion_notes: result.notes,
      });
      setCompletionNotes('');
      setCompletionFeedback({
        kind: 'success',
        message: `Visit saved locally (queued for sync) at ${new Date(result.completed_at).toLocaleString()}.`,
      });
      await refetch();
    } catch (err) {
      setCompletionFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to save visit completion.',
      });
    } finally {
      setCompleting(false);
    }
  };

  const hasFilters = Boolean(priorityFilter || statusFilter || villageFilter || searchQuery.trim());

  const resetFilters = () => {
    setPriorityFilter(undefined);
    setStatusFilter(undefined);
    setVillageFilter(undefined);
    setSearchQuery('');
  };

  return (
    <div className="ss-page-stack">
      {/* Top Section & Filters */}
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="ss-page-header">
          <div>
            <h2 style={{ fontSize: 19 }}>Daily Visit List</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
              Prioritized home visits for {data?.asha.asha_name || ashaId} ·{' '}
              {data ? `${filteredItems.length} of ${data.total_items} items` : 'Loading...'}
            </p>
          </div>
          {hasFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={resetFilters}
              leftIcon={<RotateCcw size={14} />}
            >
              Reset Filters
            </Button>
          )}
        </div>

        <div className="ss-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          <Input
            placeholder="Search name, ID, due item, house..."
            aria-label="Search visits"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search size={16} />}
          />

          <select
            aria-label="Filter by priority"
            className="ss-input"
            value={priorityFilter ?? ''}
            onChange={(e) =>
              setPriorityFilter(e.target.value ? (Number(e.target.value) as VisitPriority) : undefined)
            }
          >
            <option value="">All Priorities</option>
            <option value="1">Priority 1 (High Risk)</option>
            <option value="2">Priority 2 (Routine Due)</option>
            <option value="3">Priority 3 (This Week)</option>
          </select>

          <select
            aria-label="Filter by status"
            className="ss-input"
            value={statusFilter ?? ''}
            onChange={(e) =>
              setStatusFilter((e.target.value as VisitStatus) || undefined)
            }
          >
            <option value="">All Statuses</option>
            <option value="overdue">Overdue</option>
            <option value="due_today">Due Today</option>
            <option value="due_this_week">Due This Week</option>
          </select>

          <select
            aria-label="Filter by village"
            className="ss-input"
            value={villageFilter ?? ''}
            onChange={(e) => setVillageFilter(e.target.value || undefined)}
          >
            <option value="">All Assigned Villages</option>
            {(data?.asha.villages ?? []).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Summary pills + Pending/Completed toggle */}
        {data && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="ss-badge ss-badge-p1">
                <Filter size={11} /> P1: {data.summary_by_priority['1'] ?? 0}
              </span>
              <span className="ss-badge ss-badge-p2">P2: {data.summary_by_priority['2'] ?? 0}</span>
              <span className="ss-badge ss-badge-p3">P3: {data.summary_by_priority['3'] ?? 0}</span>
              <span className="ss-badge ss-badge-neutral">
                Unique Members: {data.unique_members_due}
              </span>
            </div>

            {data.completed_items_count !== undefined && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Button
                  size="sm"
                  variant={viewMode === 'pending' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('pending')}
                >
                  Pending ({data.total_items})
                </Button>
                <Button
                  size="sm"
                  variant={viewMode === 'completed' ? 'primary' : 'secondary'}
                  onClick={() => setViewMode('completed')}
                >
                  Completed ({data.completed_items_count})
                </Button>
                {isOfflineSqlite && (
                  <Button
                    size="sm"
                    variant={showFollowupsPanel ? 'primary' : 'secondary'}
                    onClick={() => setShowFollowupsPanel((v) => !v)}
                  >
                    Follow-up Tasks ({followupTasks.filter((t) => t.status !== 'COMPLETED').length})
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      {isOfflineSqlite && (showFollowupsPanel || missedReminders.length > 0) && (
        <FollowupTasksCard
          defaultDueDate={operationalDate}
          tasks={followupTasks}
          reminders={taskReminders}
          missedReminders={missedReminders}
          loading={tasksLoading}
          error={tasksError}
          canCreate={false}
          onRescheduleTask={rescheduleTask}
          onCompleteTask={completeTask}
        />
      )}

      {/* Content States */}
      {loading && <LoadingSkeleton rows={4} height={116} />}

      {!loading && error && (
        <ErrorState
          title="Could not load visit list"
          message={error}
          onRetry={() => void refetch()}
        />
      )}

      {!loading && !error && filteredItems.length === 0 && (
        <EmptyState
          title="No matching visits found"
          description={
            hasFilters
              ? 'Try clearing or adjusting your search query and filters.'
              : 'There are currently no due visit items for this ASHA worker.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={resetFilters}>
                Clear All Filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && filteredItems.length > 0 && (
        <div className="ss-grid ss-grid-2">
          {filteredItems.map((visit) => (
            <VisitCard
              key={`${visit.member_id}-${visit.due_item}-${visit.rule_id}`}
              visit={visit}
              onSelect={(v) => {
                setCompletionFeedback(null);
                setCompletionNotes('');
                setSelectedVisit(v);
              }}
              onOpenHousehold={(hhId) => navigate(`/asha/households/${hhId}`)}
            />
          ))}
        </div>
      )}

      {/* Visit Detail Modal */}
      <Modal
        open={Boolean(selectedVisit)}
        onClose={() => {
          setSelectedVisit(null);
          setCompletionFeedback(null);
        }}
        title={selectedVisit ? `${selectedVisit.member_name} — ${selectedVisit.due_item}` : ''}
        subtitle={selectedVisit ? `Rule ${selectedVisit.rule_id}` : undefined}
        footer={
          selectedVisit && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  const hhId = selectedVisit.household_id;
                  setSelectedVisit(null);
                  navigate(`/asha/households/${hhId}`);
                }}
              >
                Open Household Details
              </Button>
              {isOfflineSqlite && !selectedVisit.completed_at && (
                <Button
                  loading={completing}
                  onClick={() => void handleCompleteSelectedVisit()}
                  leftIcon={<CheckCircle2 size={15} />}
                >
                  Mark Visit Completed
                </Button>
              )}
              <Button
                variant={isOfflineSqlite && !selectedVisit.completed_at ? 'ghost' : 'primary'}
                onClick={() => setSelectedVisit(null)}
              >
                Done
              </Button>
            </>
          )
        }
      >
        {selectedVisit && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <PriorityBadge priority={selectedVisit.priority} highRisk={selectedVisit.is_high_risk} />
              <StatusBadge status={selectedVisit.status} />
              {selectedVisit.completed_at && (
                <span className="ss-badge ss-badge-success">
                  <CheckCircle2 size={12} /> Completed
                </span>
              )}
            </div>

            <div
              className="ss-neu-inset"
              style={{
                padding: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 10,
                fontSize: 13.5,
              }}
            >
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Member ID</div>
                <strong style={{ fontFamily: 'var(--font-mono)' }}>{selectedVisit.member_id}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Household</div>
                <strong>
                  {selectedVisit.house_no} ({selectedVisit.household_id})
                </strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Village</div>
                <strong>{selectedVisit.village}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Due Date</div>
                <strong>{selectedVisit.due_date || 'Not recorded'}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Protocol Section</div>
                <strong>{selectedVisit.source_section}</strong>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>High Risk Flag</div>
                <strong>{selectedVisit.is_high_risk ? 'Yes' : 'No'}</strong>
              </div>
            </div>

            {selectedVisit.explanation && (
              <VisitExplanationPanel explanation={selectedVisit.explanation} />
            )}

            {selectedVisit.completed_at ? (
              <div className="ss-neu-inset" style={{ padding: 12, fontSize: 13 }}>
                <strong>Completed At:</strong> {new Date(selectedVisit.completed_at).toLocaleString()}
                {selectedVisit.completion_notes && (
                  <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                    <strong>Notes:</strong> {selectedVisit.completion_notes}
                  </div>
                )}
              </div>
            ) : (
              isOfflineSqlite && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <Input
                    label="Visit Completion Notes (Optional)"
                    placeholder="e.g. Verified ANC card and counselled on nutrition"
                    value={completionNotes}
                    onChange={(e) => setCompletionNotes(e.target.value)}
                  />
                  <VoiceNoteControl
                    currentValue={completionNotes}
                    onInsertTranscript={setCompletionNotes}
                    disabled={completing}
                  />
                  <div
                    className="ss-neu-inset"
                    style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    <strong style={{ fontSize: 12.5, color: 'var(--text-heading)' }}>
                      Or Schedule a Follow-up Task & Local Reminder
                    </strong>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <Input
                        label="Follow-up Date"
                        type="date"
                        value={quickTaskDueDate}
                        onChange={(e) => setQuickTaskDueDate(e.target.value)}
                      />
                      <Input
                        label="Follow-up Reason"
                        placeholder="e.g. Revisit if beneficiary unavailable"
                        value={quickTaskReason}
                        onChange={(e) => setQuickTaskReason(e.target.value)}
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={creatingQuickTask}
                        disabled={!quickTaskReason.trim() || !quickTaskDueDate.trim() || creatingQuickTask}
                        leftIcon={<Plus size={14} />}
                        onClick={async () => {
                          if (!selectedVisit || !quickTaskReason.trim()) return;
                          setCreatingQuickTask(true);
                          setCompletionFeedback(null);
                          try {
                            await createTask({
                              householdId: selectedVisit.household_id,
                              memberId: selectedVisit.member_id,
                              sourceRecordId: `${selectedVisit.member_id}::${selectedVisit.due_item}`,
                              title: `Follow-up: ${selectedVisit.due_item} (${selectedVisit.member_name})`,
                              dueDate: quickTaskDueDate,
                              reason: quickTaskReason.trim(),
                              enableReminder: true,
                            });
                            setQuickTaskReason('');
                            setCompletionFeedback({
                              kind: 'success',
                              message: `Follow-up task scheduled for ${quickTaskDueDate} (saved offline & local reminder reconciled).`,
                            });
                          } catch (err) {
                            setCompletionFeedback({
                              kind: 'error',
                              message:
                                err instanceof Error ? err.message : 'Unable to create follow-up task.',
                            });
                          } finally {
                            setCreatingQuickTask(false);
                          }
                        }}
                      >
                        Schedule Follow-up
                      </Button>
                    </div>
                  </div>
                </div>
              )
            )}

            {completionFeedback && (
              <div
                className="ss-neu-inset"
                role={completionFeedback.kind === 'error' ? 'alert' : 'status'}
                style={{
                  padding: 12,
                  fontSize: 13,
                  borderColor:
                    completionFeedback.kind === 'error'
                      ? 'var(--status-error-border)'
                      : 'var(--status-success-border)',
                  background:
                    completionFeedback.kind === 'error'
                      ? 'var(--status-error-bg)'
                      : 'var(--status-success-bg)',
                  color:
                    completionFeedback.kind === 'error'
                      ? 'var(--status-error-text)'
                      : 'var(--status-success-text)',
                }}
              >
                {completionFeedback.message}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
