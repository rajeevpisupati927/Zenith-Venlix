import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, MapPinned, Search } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useHouseholds } from '../../hooks/useHouseholds';
import { t } from '../../i18n/strings';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  ListRow,
  Skeleton,
  StatusChip,
} from '../../components/common';

export const HouseholdsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const ashaId = user?.ashaId;

  const [villageFilter, setVillageFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data, loading, error, refetch } = useHouseholds({
    ashaId,
    village: villageFilter || undefined,
  });

  const villages = useMemo(() => {
    const set = new Set((data?.households ?? []).map((h) => h.village));
    return Array.from(set).sort();
  }, [data?.households]);

  const sortedAndFiltered = useMemo(() => {
    const list = [...(data?.households ?? [])];
    list.sort((a, b) => {
      const aHasDue = (a.due_items_count ?? 0) > 0 ? 0 : 1;
      const bHasDue = (b.due_items_count ?? 0) > 0 ? 0 : 1;
      if (aHasDue !== bHasDue) return aHasDue - bHasDue;
      return a.head_name.localeCompare(b.head_name);
    });

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (hh) =>
        hh.head_name.toLowerCase().includes(q) ||
        hh.house_no.toLowerCase().includes(q) ||
        hh.village.toLowerCase().includes(q),
    );
  }, [data?.households, searchQuery]);

  return (
    <div className="ss-page-stack">
      <div className="ss-sticky-filter-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Input
              placeholder="Search head name or house number..."
              aria-label="Search households"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search size={18} strokeWidth={1.75} />}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={t('more.mapTitle')}
            title={t('more.mapTitle')}
            onClick={() => navigate('/asha/field-maps')}
            style={{ width: 44, minWidth: 44, padding: 0, flexShrink: 0 }}
          >
            <MapPinned size={20} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>

        {villages.length > 1 && (
          <select
            aria-label="Filter households by village"
            className="ss-input"
            value={villageFilter}
            onChange={(e) => setVillageFilter(e.target.value)}
          >
            <option value="">All villages</option>
            {villages.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading && <Skeleton variant="row" count={5} height={68} />}

      {!loading && error && (
        <ErrorState
          title="Unable to load households"
          message={error}
          onRetry={() => void refetch()}
        />
      )}

      {!loading && !error && sortedAndFiltered.length === 0 && (
        <EmptyState
          icon={<Home size={20} strokeWidth={1.75} />}
          title="No households found"
          description={searchQuery || villageFilter ? 'Clear search or filter to see all homes.' : undefined}
          action={
            searchQuery || villageFilter ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setVillageFilter('');
                }}
              >
                Reset search
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && sortedAndFiltered.length > 0 && (
        <Card padding={0} className="ss-list-card">
          {sortedAndFiltered.map((hh, idx) => {
            const dueCount = hh.due_items_count ?? 0;
            const subtitle =
              villages.length > 1
                ? `${hh.members_count} members · ${hh.village}`
                : `${hh.members_count} members`;
            return (
              <ListRow
                key={hh.household_id}
                to={`/asha/households/${hh.household_id}`}
                leading={<span className="ss-house-no-badge">{hh.house_no}</span>}
                title={hh.head_name}
                subtitle={subtitle}
                showChevron
                divider={idx < sortedAndFiltered.length - 1}
                trailing={
                  dueCount > 0 ? (
                    <StatusChip variant={hh.highest_priority === 1 ? 'danger' : 'warn'}>
                      {dueCount} due
                    </StatusChip>
                  ) : undefined
                }
              />
            );
          })}
        </Card>
      )}
    </div>
  );
};
