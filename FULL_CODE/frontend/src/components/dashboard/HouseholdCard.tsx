import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Home, MapPin, Users } from 'lucide-react';
import { HouseholdSummaryOut } from '../../types/domain';
import { Button, Card, PriorityBadge } from '../common';

interface HouseholdCardProps {
  household: HouseholdSummaryOut;
  onOpen: (householdId: string) => void;
}

export const HouseholdCard: React.FC<HouseholdCardProps> = ({ household, onOpen }) => {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  return (
    <Card
      interactive
      padding={16}
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      {/* Level 1 — Summary View */}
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
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                marginTop: 2,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
              <MapPin size={13} />
              <span>{household.village}</span>
            </div>
          </div>
        </div>

        {household.highest_priority ? (
          <PriorityBadge priority={household.highest_priority} />
        ) : (
          <span className="ss-badge ss-badge-success">Up to Date</span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
        <span className="ss-badge ss-badge-neutral">
          <Users size={13} />
          {household.members_count} members
        </span>
        <span
          className={
            (household.due_items_count ?? 0) > 0 ? 'ss-badge ss-badge-warning' : 'ss-badge ss-badge-neutral'
          }
        >
          {household.due_items_count ?? 0} due item{(household.due_items_count ?? 0) === 1 ? '' : 's'}
        </span>
      </div>

      {/* Level 2 — Expanded Detail View */}
      <div
        id={detailsId}
        className="ss-disclosure-panel"
        data-open={expanded ? 'true' : 'false'}
        aria-hidden={!expanded}
      >
        <div className="ss-disclosure-inner">
          <div className="ss-neu-inset" style={{ padding: 12 }}>
            <div className="ss-kv-grid">
              <div>
                <div className="ss-kv-label">Household ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {household.household_id}
                </div>
              </div>
              <div>
                <div className="ss-kv-label">Head Member ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {household.head_member_id}
                </div>
              </div>
              <div>
                <div className="ss-kv-label">Assigned ASHA</div>
                <div className="ss-kv-value">
                  {household.asha_name} ({household.asha_id})
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingTop: 8,
          borderTop: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
        }}
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((v) => !v)}
          rightIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        >
          {expanded ? 'Hide Details' : 'View Details'}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onOpen(household.household_id)}
          rightIcon={<ChevronRight size={14} />}
        >
          Open Household
        </Button>
      </div>
    </Card>
  );
};
