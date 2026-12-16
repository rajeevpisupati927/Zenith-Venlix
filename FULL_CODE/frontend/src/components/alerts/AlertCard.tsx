import React from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, MapPin, ShieldAlert } from 'lucide-react';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { Button, Card } from '../common';

interface AlertCardProps {
  alert: EscalationAlertItem;
  onStatusChange?: (id: string, nextStatus: AlertStatus) => void;
  onOpenHousehold?: (householdId: string) => void;
}

export const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  onStatusChange,
  onOpenHousehold,
}) => {
  const isCritical = alert.severity === 'critical' || alert.severity === 'high';

  return (
    <Card
      padding={18}
      style={{
        borderLeft: isCritical
          ? '4px solid var(--priority-1-border)'
          : '4px solid var(--accent-primary)',
        background: isCritical ? 'var(--priority-1-surface)' : undefined,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: isCritical ? 'var(--priority-1-bg)' : 'var(--priority-2-bg)',
              color: isCritical ? 'var(--priority-1-text)' : 'var(--priority-2-text)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isCritical ? <ShieldAlert size={18} /> : <AlertTriangle size={18} />}
          </span>
          <div>
            <h3 style={{ fontSize: 16 }}>{alert.title}</h3>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Source: {alert.trigger_source}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className={isCritical ? 'ss-badge ss-badge-p1' : 'ss-badge ss-badge-p2'}>
            {alert.severity.toUpperCase()}
          </span>
          <span className="ss-badge ss-badge-soft">
            Status: {alert.status.toUpperCase()}
          </span>
          {alert.isDevelopmentFixture && (
            <span className="ss-badge ss-badge-p3">Dev Preview Fixture</span>
          )}
        </div>
      </div>

      <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.5 }}>
        {alert.description}
      </p>

      {alert.recommended_action && (
        <div
          className="ss-neu-inset"
          style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text-secondary)' }}
        >
          <strong style={{ color: 'var(--text-heading)' }}>Guidance Note:</strong>{' '}
          {alert.recommended_action}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          fontSize: 12.5,
          color: 'var(--text-secondary)',
        }}
      >
        {alert.member_name && (
          <span>
            <strong>Member:</strong> {alert.member_name} ({alert.member_id})
          </span>
        )}
        {alert.village && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={13} />
            {alert.village}
          </span>
        )}
        {alert.source_section && (
          <span className="ss-badge ss-badge-neutral">{alert.source_section}</span>
        )}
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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {alert.status === 'open' && onStatusChange && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onStatusChange(alert.id, 'acknowledged')}
              leftIcon={<CheckCircle2 size={14} />}
            >
              Acknowledge (Local UI)
            </Button>
          )}
          {alert.status !== 'referred' && onStatusChange && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => onStatusChange(alert.id, 'referred')}
            >
              Mark Referred (Local UI)
            </Button>
          )}
        </div>

        {alert.household_id && onOpenHousehold && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onOpenHousehold(alert.household_id!)}
            leftIcon={<ExternalLink size={14} />}
          >
            Open Household
          </Button>
        )}
      </div>
    </Card>
  );
};
