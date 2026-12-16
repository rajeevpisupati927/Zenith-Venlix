import React from 'react';
import { Calendar, ChevronRight, Home, MapPin } from 'lucide-react';
import { VisitItemOut } from '../../types/domain';
import { Card, PriorityBadge, StatusBadge } from '../common';

interface VisitCardProps {
  visit: VisitItemOut;
  onSelect: (visit: VisitItemOut) => void;
  onOpenHousehold?: (householdId: string) => void;
}

export const VisitCard: React.FC<VisitCardProps> = ({
  visit,
  onSelect,
  onOpenHousehold,
}) => {
  return (
    <Card
      interactive
      padding={16}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        borderLeft: visit.priority === 1 ? '4px solid var(--priority-1-border)' : undefined,
      }}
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
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{visit.member_name}</h3>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                color: 'var(--text-muted)',
              }}
            >
              {visit.member_id}
            </span>
          </div>
          <div
            style={{
              marginTop: 4,
              fontSize: 14,
              fontWeight: 700,
              color: 'var(--accent-primary)',
            }}
          >
            Due: {visit.due_item}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <PriorityBadge priority={visit.priority} highRisk={visit.is_high_risk} />
          <StatusBadge status={visit.status} />
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          fontSize: 13,
          color: 'var(--text-secondary)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <MapPin size={14} />
          {visit.village} · House {visit.house_no}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Calendar size={14} />
          {visit.due_date ? `Due ${visit.due_date}` : 'Date not recorded'}
        </span>
        <span className="ss-badge ss-badge-neutral">{visit.source_section}</span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          paddingTop: 10,
          borderTop: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
        }}
      >
        {onOpenHousehold ? (
          <button
            type="button"
            className="ss-btn ss-btn-ghost ss-btn-sm"
            onClick={() => onOpenHousehold(visit.household_id)}
            style={{ paddingLeft: 6, paddingRight: 10 }}
          >
            <Home size={14} />
            <span>Household {visit.household_id}</span>
          </button>
        ) : (
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{visit.household_id}</span>
        )}

        <button
          type="button"
          className="ss-btn ss-btn-secondary ss-btn-sm"
          onClick={() => onSelect(visit)}
        >
          <span>View Details</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </Card>
  );
};
