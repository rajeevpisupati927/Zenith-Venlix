import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Filter, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useVisits } from '../../hooks/useVisits';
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
} from '../../components/common';
import { VisitCard } from '../../components/dashboard/VisitCard';

export const VisitListPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const ashaId = user?.ashaId || 'ASHA-096P';

  const [priorityFilter, setPriorityFilter] = useState<VisitPriority | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<VisitStatus | undefined>(undefined);
  const [villageFilter, setVillageFilter] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVisit, setSelectedVisit] = useState<VisitItemOut | null>(null);

  const { data, loading, error, refetch } = useVisits(ashaId, {
    priority: priorityFilter,
    status: statusFilter,
    village: villageFilter,
  });

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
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
  }, [data?.items, searchQuery]);

  const hasFilters = Boolean(priorityFilter || statusFilter || villageFilter || searchQuery.trim());

  const resetFilters = () => {
    setPriorityFilter(undefined);
    setStatusFilter(undefined);
    setVillageFilter(undefined);
    setSearchQuery('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filters & Search Card */}
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            <h2 style={{ fontSize: 18 }}>Daily Visit List</h2>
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

        {/* Summary pills */}
        {data && (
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
        )}
      </Card>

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
              onSelect={setSelectedVisit}
              onOpenHousehold={(hhId) => navigate(`/asha/households/${hhId}`)}
            />
          ))}
        </div>
      )}

      {/* Visit Detail Modal */}
      <Modal
        open={Boolean(selectedVisit)}
        onClose={() => setSelectedVisit(null)}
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
              <Button onClick={() => setSelectedVisit(null)}>Done</Button>
            </>
          )
        }
      >
        {selectedVisit && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <PriorityBadge priority={selectedVisit.priority} highRisk={selectedVisit.is_high_risk} />
              <StatusBadge status={selectedVisit.status} />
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
          </div>
        )}
      </Modal>
    </div>
  );
};
