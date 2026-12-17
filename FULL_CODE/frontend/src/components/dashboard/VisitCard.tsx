import React, { useId, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, ChevronUp, Home, MapPin } from 'lucide-react';
import { VisitItemOut } from '../../types/domain';
import { Button, Card, PriorityBadge, StatusBadge } from '../common';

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
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const isP1 = visit.priority === 1;

  return (
    <Card
      interactive
      padding={16}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        borderLeft: isP1 ? '4px solid var(--status-error-solid-bg)' : undefined,
      }}
    >
      {/* Level 1: Compact Summary View */}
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
          <h3 style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{visit.member_name}</h3>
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
          <div
            style={{
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MapPin size={13} />
              {visit.village} · House {visit.house_no}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Calendar size={13} />
              {visit.due_date ? `Due ${visit.due_date}` : 'Date not recorded'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <PriorityBadge priority={visit.priority} highRisk={visit.is_high_risk} />
          <StatusBadge status={visit.status} />
        </div>
      </div>

      {visit.explanation && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span
              className="ss-badge ss-badge-soft"
              style={{ fontSize: 11 }}
              title={visit.explanation.human_readable_explanation}
            >
              {visit.explanation.rule_version} · {visit.explanation.rule_approval_status}
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4, margin: 0 }}>
            {visit.explanation.human_readable_explanation}
          </p>
        </div>
      )}

      {/* Level 2: Expandable Detail View */}
      <div
        id={detailsId}
        className="ss-disclosure-panel"
        data-open={expanded ? 'true' : 'false'}
        aria-hidden={!expanded}
      >
        <div className="ss-disclosure-inner">
          <div
            className="ss-neu-inset"
            style={{
              padding: 12,
              marginTop: 2,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div className="ss-kv-grid">
              <div>
                <div className="ss-kv-label">Member ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {visit.member_id}
                </div>
              </div>
              <div>
                <div className="ss-kv-label">Protocol Section</div>
                <div className="ss-kv-value">{visit.source_section}</div>
              </div>
              <div>
                <div className="ss-kv-label">Rule ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {visit.rule_id}
                </div>
              </div>
              <div>
                <div className="ss-kv-label">Household ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {visit.household_id}
                </div>
              </div>
            </div>

            {onOpenHousehold && (
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenHousehold(visit.household_id)}
                  leftIcon={<Home size={14} />}
                >
                  Open Household {visit.household_id}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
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
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((prev) => !prev)}
          rightIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        >
          {expanded ? 'Hide Details' : 'View Details'}
        </Button>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => onSelect(visit)}
          rightIcon={<ChevronRight size={14} />}
        >
          Visit Action
        </Button>
      </div>
    </Card>
  );
};
