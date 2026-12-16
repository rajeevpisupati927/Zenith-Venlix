import React from 'react';
import { ChevronRight, Home, MapPin, Users } from 'lucide-react';
import { HouseholdSummaryOut } from '../../types/domain';
import { Card, PriorityBadge } from '../common';

interface HouseholdCardProps {
  household: HouseholdSummaryOut;
  onOpen: (householdId: string) => void;
}

export const HouseholdCard: React.FC<HouseholdCardProps> = ({ household, onOpen }) => {
  return (
    <Card
      interactive
      padding={16}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <span
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: 'var(--accent-soft-bg)',
              color: 'var(--text-heading)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Home size={18} />
          </span>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: 16, overflowWrap: 'anywhere' }}>
              House {household.house_no} · {household.head_name}
            </h3>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--text-muted)',
                marginTop: 2,
              }}
            >
              {household.household_id}
            </div>
          </div>
        </div>

        {household.highest_priority ? (
          <PriorityBadge priority={household.highest_priority} />
        ) : (
          <span className="ss-badge ss-badge-neutral">No Pending Visits</span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          flexWrap: 'wrap',
          fontSize: 13,
          color: 'var(--text-secondary)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <MapPin size={14} />
          {household.village}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Users size={14} />
          {household.members_count} members
        </span>
        <span className="ss-badge ss-badge-soft">
          {household.due_items_count ?? 0} due item{(household.due_items_count ?? 0) === 1 ? '' : 's'}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          paddingTop: 8,
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          className="ss-btn ss-btn-secondary ss-btn-sm"
          onClick={() => onOpen(household.household_id)}
        >
          <span>Open Household</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </Card>
  );
};
