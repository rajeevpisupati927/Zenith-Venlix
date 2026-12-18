import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Home, MapPin, Users } from 'lucide-react';
import { HouseholdSummaryOut } from '../../types/domain';
import { t } from '../../i18n/strings';
import { Button, Card, PriorityBadge, StatusChip, TechnicalDetails } from '../common';

interface HouseholdCardProps {
  household: HouseholdSummaryOut;
  onOpen: (householdId: string) => void;
}

export const HouseholdCard: React.FC<HouseholdCardProps> = ({ household, onOpen }) => {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const dueCount = household.due_items_count ?? 0;

  return (
    <Card
      interactive
      padding={16}
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      {/* Level 1 — Full-width title row, chips below */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span
            style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-control)',
              background: 'var(--accent-soft-bg)',
              color: 'var(--text-heading)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Home size={18} strokeWidth={1.75} />
          </span>
          <div className="ss-card-title-row">
            <h3 style={{ fontSize: 16, overflowWrap: 'break-word', wordBreak: 'normal' }}>
              House {household.house_no} · {household.head_name}
            </h3>
            <div
              style={{
                fontSize: 13,
                color: 'var(--text-secondary)',
                marginTop: 2,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={14} strokeWidth={1.75} />
                {household.village}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={14} strokeWidth={1.75} />
                {household.members_count} members
              </span>
            </div>
          </div>
        </div>

        <div className="ss-chips-row">
          {household.highest_priority ? (
            <PriorityBadge priority={household.highest_priority} />
          ) : (
            <StatusChip variant="success">Up to date</StatusChip>
          )}
          {dueCount > 0 && (
            <StatusChip variant="neutral">
              {dueCount} due
            </StatusChip>
          )}
        </div>
      </div>

      {/* Level 2 — Expanded Detail View */}
      <div
        id={detailsId}
        className="ss-disclosure-panel"
        data-open={expanded ? 'true' : 'false'}
        aria-hidden={!expanded}
      >
        <div className="ss-disclosure-inner">
          <div className="ss-inner-section">
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              <strong>Assigned ASHA:</strong> {household.asha_name}
            </div>
            <TechnicalDetails>
              <div>Household ID: <code>{household.household_id}</code></div>
              <div>Head member ID: <code>{household.head_member_id}</code></div>
              <div>ASHA ID: <code>{household.asha_id}</code></div>
            </TechnicalDetails>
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
          rightIcon={expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        >
          {expanded ? t('common.hideDetails') : t('common.viewDetails')}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onOpen(household.household_id)}
          rightIcon={<ChevronRight size={15} />}
        >
          {t('common.openHousehold')}
        </Button>
      </div>
    </Card>
  );
};
