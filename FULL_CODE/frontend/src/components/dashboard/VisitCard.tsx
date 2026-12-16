import React, { useId, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Home,
  MapPin,
  SlidersHorizontal,
} from 'lucide-react';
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

  return (
    <Card
      interactive
      padding={16}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        borderLeft:
          visit.priority === 1 && !visit.completed_at
            ? '4px solid var(--status-error-solid-bg)'
            : visit.completed_at
              ? '4px solid var(--status-success-text)'
              : undefined,
      }}
    >
      {/* Level 1 — Compact Summary View */}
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
              fontSize: 13.5,
              fontWeight: 700,
              color: 'var(--accent-primary)',
            }}
          >
            {visit.due_item}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <PriorityBadge priority={visit.priority} highRisk={visit.is_high_risk} />
          {visit.completed_at ? (
            <span className="ss-badge ss-badge-success">
              <CheckCircle2 size={12} /> Completed
            </span>
          ) : (
            <StatusBadge status={visit.status} />
          )}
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
      </div>

      {/* Level 2 — Expanded Detail View */}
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
                <div className="ss-kv-label">Household ID</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {visit.household_id}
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
                <div className="ss-kv-label">Risk Classification</div>
                <div className="ss-kv-value">
                  {visit.is_high_risk ? 'High-Risk Follow-up' : 'Routine Protocol Follow-up'}
                </div>
              </div>
              <div>
                <div className="ss-kv-label">Assigned ASHA</div>
                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                  {visit.asha_id}
                </div>
              </div>
            </div>

            {visit.is_high_risk && !visit.completed_at && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--status-warning-bg)',
                  border: '1px solid var(--status-warning-border)',
                  color: 'var(--status-warning-text)',
                  fontSize: 12.5,
                }}
              >
                <strong>Guidance Note:</strong> Prioritize home visit and screen for danger signs;
                refer to ANM / Medical Officer if clinical escalation criteria are present.
              </div>
            )}

            {visit.completed_at && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--status-success-bg)',
                  border: '1px solid var(--status-success-border)',
                  color: 'var(--status-success-text)',
                  fontSize: 12.5,
                }}
              >
                <strong>Completed:</strong> {new Date(visit.completed_at).toLocaleString()}
                {visit.completion_notes ? ` — ${visit.completion_notes}` : ''}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Consistent Card Footer Actions */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingTop: 10,
          borderTop: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((v) => !v)}
            rightIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          >
            {expanded ? 'Hide Details' : 'View Details'}
          </Button>

          {onOpenHousehold && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onOpenHousehold(visit.household_id)}
              leftIcon={<Home size={14} />}
            >
              Household
            </Button>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant={visit.completed_at ? 'ghost' : 'primary'}
          onClick={() => onSelect(visit)}
          leftIcon={<SlidersHorizontal size={14} />}
        >
          {visit.completed_at ? 'Record' : 'Visit Action'}
        </Button>
      </div>
    </Card>
  );
};
