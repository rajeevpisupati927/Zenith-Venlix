import React, { useMemo, useState } from 'react';
import { MapPinned } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useHouseholds } from '../../hooks/useHouseholds';
import { useVisits } from '../../hooks/useVisits';
import { HouseholdSummaryOut, VisitItemOut } from '../../types/domain';
import { t } from '../../i18n/strings';
import { formatVisitName } from '../../utils/visitNames';
import {
  Banner,
  Card,
  EmptyState,
  ErrorState,
  ExpandableSection,
  ListRow,
  Skeleton,
  StatusBadge,
  StatusChip,
  TechnicalDetails,
} from '../../components/common';

interface VillageRouteGroup {
  village: string;
  households: HouseholdSummaryOut[];
  dueVisitsCount: number;
  p1Count: number;
  overdueCount: number;
}

export const FieldMapsPage: React.FC = () => {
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
      if (existing) existing.push(visit);
      else map.set(visit.household_id, [visit]);
    }
    return map;
  }, [visits]);

  const villageGroups = useMemo<VillageRouteGroup[]>(() => {
    const grouped = new Map<string, HouseholdSummaryOut[]>();
    for (const hh of households) {
      const key = hh.village || 'Assigned village';
      const list = grouped.get(key);
      if (list) list.push(hh);
      else grouped.set(key, [hh]);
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

  const loading = hhLoading || visitsLoading;
  const locatedCount = 0; // Current schema provides village + house_no only

  return (
    <div className="ss-page-stack">
      {/* Location Coverage Card */}
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 15, color: 'var(--text-heading)' }}>
            {locatedCount} of {households.length} houses have a location
          </strong>
          <StatusChip variant="neutral">{villageGroups.length} villages</StatusChip>
        </div>

        <div className="ss-stacked-bar" aria-label="Households with GPS location">
          <span
            style={{
              width: households.length > 0 ? `${(locatedCount / households.length) * 100}%` : '0%',
              background: 'var(--palette-ocean-blue)',
            }}
          />
        </div>

        <Banner variant="info">
          Urgent houses come first. Distances require captured house GPS locations.
        </Banner>

        <TechnicalDetails>
          <div>Map tiles &amp; household latitude/longitude coordinates require V2 offline geospatial storage.</div>
          <div>Households below are ordered by clinical priority (`P1` → `P2` → `P3`) and house number.</div>
        </TechnicalDetails>
      </Card>

      {hhError && (
        <ErrorState
          title="Unable to load household routes"
          message={hhError}
          onRetry={() => void refetchHouseholds()}
        />
      )}

      {!loading && !hhError && villageGroups.length > 1 && (
        <div role="tablist" aria-label="Filter by village" className="ss-chips-row">
          <button
            type="button"
            role="tab"
            aria-selected={selectedVillage === 'ALL'}
            onClick={() => setSelectedVillage('ALL')}
            className={`ss-btn ss-btn-sm ${selectedVillage === 'ALL' ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
          >
            All villages ({villageGroups.length})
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

      {loading ? (
        <Skeleton variant="card" count={2} height={96} />
      ) : !hhError && visibleGroups.length === 0 ? (
        <EmptyState
          icon={<MapPinned size={20} strokeWidth={1.75} />}
          title="No assigned households for field routes"
          description="Check More › Sync and review › Settings › Advanced to verify your data mode."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleGroups.map((group, idx) => (
            <ExpandableSection
              key={group.village}
              variant="card"
              defaultExpanded={idx === 0 || selectedVillage !== 'ALL'}
              icon={<MapPinned size={20} strokeWidth={1.75} />}
              title={group.village}
              subtitle={`${group.households.length} houses`}
              badge={
                <div className="ss-chips-row">
                  {group.p1Count > 0 && (
                    <StatusChip variant="danger">{group.p1Count} {t('status.urgent')}</StatusChip>
                  )}
                  {group.overdueCount > 0 && (
                    <StatusChip variant="warn">{group.overdueCount} {t('status.overdue')}</StatusChip>
                  )}
                </div>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {group.households.map((hh, hIdx) => {
                  const hhVisits = visitsByHousehold.get(hh.household_id) ?? [];
                  const dueCount = hh.due_items_count ?? hhVisits.length;
                  const edge =
                    hh.highest_priority === 1
                      ? 'danger'
                      : hh.highest_priority === 2
                        ? 'warn'
                        : 'none';
                  const subtitle =
                    hhVisits.length > 0
                      ? `Next: ${hhVisits[0].member_name} (${formatVisitName(hhVisits[0].due_item)})`
                      : `${hh.members_count} members`;

                  return (
                    <ListRow
                      key={hh.household_id}
                      to={`/asha/households/${hh.household_id}`}
                      leading={<span className="ss-house-no-badge">{hh.house_no}</span>}
                      title={hh.head_name}
                      subtitle={subtitle}
                      edge={edge}
                      showChevron
                      divider={hIdx < group.households.length - 1}
                      trailing={
                        hhVisits.length > 0 ? (
                          <StatusBadge status={hhVisits[0].status} dueDate={hhVisits[0].due_date} />
                        ) : dueCount > 0 ? (
                          <StatusChip variant="info">{dueCount} due</StatusChip>
                        ) : undefined
                      }
                    />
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
