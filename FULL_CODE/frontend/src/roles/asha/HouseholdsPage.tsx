import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useHouseholds } from '../../hooks/useHouseholds';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
} from '../../components/common';
import { HouseholdCard } from '../../components/dashboard/HouseholdCard';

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

  const filteredHouseholds = useMemo(() => {
    const list = data?.households ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (hh) =>
        hh.head_name.toLowerCase().includes(q) ||
        hh.house_no.toLowerCase().includes(q) ||
        hh.household_id.toLowerCase().includes(q) ||
        hh.village.toLowerCase().includes(q),
    );
  }, [data?.households, searchQuery]);

  return (
    <div className="ss-page-stack">
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="ss-page-header">
          <div>
            <h2 style={{ fontSize: 19 }}>Assigned Households</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
              Select a household to inspect members, available health context, and due visits.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {data && (
              <span className="ss-badge ss-badge-info">
                {filteredHouseholds.length} household{filteredHouseholds.length === 1 ? '' : 's'}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => navigate('/asha/map')}
            >
              <MapPin size={15} /> Field Map &amp; Routes
            </Button>
          </div>
        </div>

        <div className="ss-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          <Input
            placeholder="Search head name, house no, household ID..."
            aria-label="Search households"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search size={16} />}
          />

          <select
            aria-label="Filter households by village"
            className="ss-input"
            value={villageFilter}
            onChange={(e) => setVillageFilter(e.target.value)}
          >
            <option value="">All Villages</option>
            {villages.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading && <LoadingSkeleton rows={4} height={124} />}

      {!loading && error && (
        <ErrorState
          title="Unable to load households"
          message={error}
          onRetry={() => void refetch()}
        />
      )}

      {!loading && !error && filteredHouseholds.length === 0 && (
        <EmptyState
          title="No households matched"
          description="Try clearing your search filter or verify the ASHA worker ID."
          action={
            searchQuery || villageFilter ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setVillageFilter('');
                }}
              >
                Reset Search
              </Button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && filteredHouseholds.length > 0 && (
        <div className="ss-grid ss-grid-2">
          {filteredHouseholds.map((hh) => (
            <HouseholdCard
              key={hh.household_id}
              household={hh}
              onOpen={(id) => navigate(`/asha/households/${id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
