import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardList,
  Compass,
  Home,
  Info,
  MapPin,
  MapPinned,
  Navigation,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useHouseholds } from '../../hooks/useHouseholds';
import { useVisits } from '../../hooks/useVisits';
import { HouseholdSummaryOut, VisitItemOut } from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ExpandableSection,
  LoadingSkeleton,
  PriorityBadge,
  StatCard,
  StatusBadge,
} from '../../components/common';

interface VillageRouteGroup {
  village: string;
  households: HouseholdSummaryOut[];
  dueVisitsCount: number;
  p1Count: number;
  overdueCount: number;
}

export const FieldMapsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const ashaId = user?.ashaId;

  const {
    data: hhData,
    loading: hhLoading,
    error: hhError,
    refetch: refetchHouseholds,
  } = useHouseholds({ ashaId });
  const { data: visitsData, loading: visitsLoading } = useVisits(ashaId);

  const [selectedVillage, setSelectedVillage] = useState<string>('ALL');

  const households = hhData?.households ?? [];
  const visits = visitsData?.items ?? [];

  const visitsByHousehold = useMemo(() => {
    const map = new Map<string, VisitItemOut[]>();
    for (const visit of visits) {
      const existing = map.get(visit.household_id);
      if (existing) {
        existing.push(visit);
      } else {
        map.set(visit.household_id, [visit]);
      }
    }
    return map;
  }, [visits]);

  const villageGroups = useMemo<VillageRouteGroup[]>(() => {
    const grouped = new Map<string, HouseholdSummaryOut[]>();
    for (const hh of households) {
      const key = hh.village || 'Unassigned Village';
      const list = grouped.get(key);
      if (list) {
        list.push(hh);
      } else {
        grouped.set(key, [hh]);
      }
    }

    const groups: VillageRouteGroup[] = [];
    for (const [village, items] of grouped.entries()) {
      const sortedHouseholds = [...items].sort((a, b) => {
        const pa = a.highest_priority ?? 99;
        const pb = b.highest_priority ?? 99;
        if (pa !== pb) return pa - pb;
        const da = a.due_items_count ?? 0;
        const db = b.due_items_count ?? 0;
        if (da !== db) return db - da;
        return a.house_no.localeCompare(b.house_no, undefined, { numeric: true });
      });

      let dueVisitsCount = 0;
      let p1Count = 0;
      let overdueCount = 0;
      for (const hh of sortedHouseholds) {
        const hhVisits = visitsByHousehold.get(hh.household_id) ?? [];
        dueVisitsCount += hhVisits.length || hh.due_items_count || 0;
        if (hh.highest_priority === 1 || hhVisits.some((v) => v.priority === 1)) {
          p1Count += 1;
        }
        overdueCount += hhVisits.filter((v) => v.status === 'overdue').length;
      }

      groups.push({
        village,
        households: sortedHouseholds,
        dueVisitsCount,
        p1Count,
        overdueCount,
      });
    }

    return groups.sort((a, b) => {
      if (b.p1Count !== a.p1Count) return b.p1Count - a.p1Count;
      if (b.dueVisitsCount !== a.dueVisitsCount) return b.dueVisitsCount - a.dueVisitsCount;
      return a.village.localeCompare(b.village);
    });
  }, [households, visitsByHousehold]);

  const visibleGroups = useMemo(() => {
    if (selectedVillage === 'ALL') return villageGroups;
    return villageGroups.filter((g) => g.village === selectedVillage);
  }, [villageGroups, selectedVillage]);

  const totalDueHouseholds = households.filter((h) => (h.due_items_count ?? 0) > 0).length;
  const totalP1Households = households.filter((h) => h.highest_priority === 1).length;
  const loading = hhLoading || visitsLoading;

  return (
    <div className="ss-page-stack">
      {/* Top Section: Header & Context */}
      <Card
        padding={18}
        style={{
          borderTop: '3px solid var(--palette-deep-navy)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div className="ss-page-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              <span className="ss-badge ss-badge-info">Field Routing</span>
              <span className="ss-badge ss-badge-neutral">
                {villageGroups.length} {villageGroups.length === 1 ? 'Village' : 'Villages'}
              </span>
            </div>
            <h2 style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPinned size={20} style={{ color: 'var(--palette-ocean-blue)', flexShrink: 0 }} />
              <span>Field Maps &amp; Routes</span>
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Village-by-village household round planner ordered from your assigned households and visit priorities.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              onClick={() => navigate('/asha/visits')}
              rightIcon={<ArrowRight size={15} />}
            >
              Visit Queue
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/asha/households')}
              leftIcon={<Home size={15} />}
            >
              All Households
            </Button>
          </div>
        </div>
      </Card>

      {/* Primary KPI Row */}
      {loading ? (
        <LoadingSkeleton rows={2} height={98} />
      ) : (
        <div className="ss-grid ss-grid-stats">
          <StatCard
            label="Assigned Villages"
            value={villageGroups.length}
            subtitle="Active field coverage areas"
            icon={<Compass size={18} />}
            highlight="ocean"
          />
          <StatCard
            label="Mapped Houses"
            value={households.length}
            subtitle="Indexed by village & house no."
            icon={<Home size={18} />}
          />
          <StatCard
            label="Houses With Due Visits"
            value={totalDueHouseholds}
            subtitle="Prioritized for field rounds"
            icon={<Navigation size={18} />}
            highlight="cyan"
            onClick={() => navigate('/asha/visits')}
          />
          <StatCard
            label="Priority 1 Stops"
            value={totalP1Households}
            subtitle="Urgent household follow-ups"
            icon={<MapPin size={18} />}
            highlight="navy"
            onClick={() => navigate('/asha/visits')}
          />
        </div>
      )}

      {/* Honest Offline Map & GPS Integration Status */}
      <Card className="ss-surface-supporting" padding={16}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span
            aria-hidden="true"
            style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-card)',
              border: '1px solid var(--border-subtle)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--palette-ocean-blue)',
              flexShrink: 0,
            }}
          >
            <Info size={18} />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
                Interactive Map Tiles &amp; GPS Coordinates Pending
              </strong>
              <span className="ss-badge ss-badge-neutral">Village &amp; House No. Mode</span>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.55 }}>
              Current household records store village names and house numbers without latitude/longitude
              coordinates or offline map tiles. Households below are grouped by village and sorted by
              visit urgency so you can plan field rounds accurately without fabricated GPS positions.
            </p>
          </div>
        </div>
      </Card>

      {hhError && (
        <ErrorState
          title="Unable to load household route data"
          message={hhError}
          onRetry={() => void refetchHouseholds()}
        />
      )}

      {/* Village Filter Pills */}
      {!loading && !hhError && villageGroups.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter routes by village"
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedVillage === 'ALL'}
            onClick={() => setSelectedVillage('ALL')}
            className={`ss-btn ss-btn-sm ${selectedVillage === 'ALL' ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
          >
            All Villages ({villageGroups.length})
          </button>
          {villageGroups.map((group) => (
            <button
              key={group.village}
              type="button"
              role="tab"
              aria-selected={selectedVillage === group.village}
              onClick={() => setSelectedVillage(group.village)}
              className={`ss-btn ss-btn-sm ${selectedVillage === group.village ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
            >
              {group.village} ({group.households.length})
            </button>
          ))}
        </div>
      )}

      {/* Secondary Section: Village Route Groups with Progressive Disclosure */}
      {!loading && !hhError && visibleGroups.length === 0 ? (
        <EmptyState
          title="No assigned households for field routing"
          description="Verify your local SQLite package or data mode in Profile & Settings to view village routes."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleGroups.map((group, idx) => (
            <ExpandableSection
              key={group.village}
              defaultExpanded={idx === 0 || selectedVillage !== 'ALL'}
              icon={<MapPinned size={18} />}
              title={group.village}
              subtitle={`${group.households.length} houses · ${group.dueVisitsCount} due visits`}
              badge={
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {group.p1Count > 0 && (
                    <span className="ss-badge ss-badge-error">{group.p1Count} P1</span>
                  )}
                  {group.overdueCount > 0 && (
                    <span className="ss-badge ss-badge-warning">{group.overdueCount} Overdue</span>
                  )}
                </div>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
                {group.households.map((hh) => {
                  const hhVisits = visitsByHousehold.get(hh.household_id) ?? [];
                  const dueCount = hh.due_items_count ?? hhVisits.length;

                  return (
                    <div
                      key={hh.household_id}
                      className="ss-neu-inset"
                      style={{
                        padding: '12px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: 14,
                              color: 'var(--text-heading)',
                            }}
                          >
                            House {hh.house_no}
                          </span>
                          {hh.highest_priority && <PriorityBadge priority={hh.highest_priority} />}
                          <span
                            className={`ss-badge ${dueCount > 0 ? 'ss-badge-info' : 'ss-badge-neutral'}`}
                          >
                            {dueCount} due
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                          Head: {hh.head_name} · {hh.members_count} members · ID {hh.household_id}
                        </div>
                        {hhVisits.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              gap: 6,
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              marginTop: 6,
                            }}
                          >
                            <ClipboardList size={13} style={{ color: 'var(--palette-ocean-blue)' }} />
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              Next: {hhVisits[0].member_name} ({hhVisits[0].due_item})
                            </span>
                            <StatusBadge status={hhVisits[0].status} />
                          </div>
                        )}
                      </div>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => navigate(`/asha/households/${hh.household_id}`)}
                        rightIcon={<ArrowRight size={14} />}
                      >
                        Open House
                      </Button>
                    </div>
                  );
                })}
              </div>
            </ExpandableSection>
          ))}
        </div>
      )}
    </div>
  );
};
