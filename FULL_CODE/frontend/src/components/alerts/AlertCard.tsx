import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { humanize, t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import { Button, Card, StatusChip, TechnicalDetails } from '../common';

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
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const isCritical = alert.severity === 'critical';
  const isHighOrMod = alert.severity === 'high' || alert.severity === 'moderate';

  const severityVariant = isCritical ? 'danger' : isHighOrMod ? 'warn' : 'info';
  const statusVariant =
    alert.status === 'referred' || alert.status === 'resolved'
      ? 'success'
      : alert.status === 'acknowledged'
        ? 'neutral'
        : 'warn';

  return (
    <Card
      padding={16}
      style={{
        borderLeft: isCritical
          ? '4px solid var(--status-danger-fg)'
          : isHighOrMod
            ? '4px solid var(--status-warn-fg)'
            : '4px solid var(--accent-primary)',
        background: isCritical ? 'var(--status-danger-bg)' : undefined,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      {/* Level 1 — Full-width title row, wrapping chip row below */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--radius-control)',
              background: isCritical
                ? 'var(--status-error-solid-bg)'
                : isHighOrMod
                  ? 'var(--status-warn-bg)'
                  : 'var(--status-info-bg)',
              color: isCritical
                ? 'var(--status-error-solid-text)'
                : isHighOrMod
                  ? 'var(--status-warn-fg)'
                  : 'var(--status-info-fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isCritical ? <ShieldAlert size={18} strokeWidth={1.75} /> : <AlertTriangle size={18} strokeWidth={1.75} />}
          </span>
          <div className="ss-card-title-row">
            <h3 style={{ fontSize: 15.5, overflowWrap: 'break-word', wordBreak: 'normal' }}>
              {alert.title}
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
              {alert.member_name && <span>{alert.member_name}</span>}
              {alert.village && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={13} strokeWidth={1.75} />
                  {alert.village}
                </span>
              )}
              <span className="ss-date-nowrap">
                {formatDay(alert.recorded_at)} · {formatTime(alert.recorded_at)}
              </span>
            </div>
          </div>
        </div>

        <div className="ss-chips-row">
          <StatusChip variant={severityVariant}>{humanize(alert.severity)}</StatusChip>
          <StatusChip variant={statusVariant}>{humanize(alert.status)}</StatusChip>
          {alert.isDevelopmentFixture && (
            <StatusChip variant="neutral">{t('ai.badgePreview')}</StatusChip>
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
            <p style={{ fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
              {alert.description}
            </p>

            {alert.recommended_action && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-heading)' }}>What to do:</strong>{' '}
                {alert.recommended_action}
              </div>
            )}

            <TechnicalDetails>
              <div>Trigger source: <code>{humanize(alert.trigger_source)}</code></div>
              {alert.member_id && <div>Member ID: <code>{alert.member_id}</code></div>}
              {alert.source_section && <div>Protocol section: <code>{alert.source_section}</code></div>}
              <div>Recorded timestamp: <code>{alert.recorded_at}</code></div>
            </TechnicalDetails>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {alert.status === 'open' && onStatusChange && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onStatusChange(alert.id, 'acknowledged')}
                  leftIcon={<CheckCircle2 size={15} />}
                >
                  {t('alerts.acknowledge')}
                </Button>
              )}
              {alert.status !== 'referred' && onStatusChange && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onStatusChange(alert.id, 'referred')}
                >
                  {t('alerts.markReferred')}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Footer */}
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
          variant="secondary"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded((v) => !v)}
          rightIcon={expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        >
          {expanded ? t('common.hideDetails') : t('common.viewDetails')}
        </Button>

        {alert.household_id && onOpenHousehold && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onOpenHousehold(alert.household_id!)}
            leftIcon={<ExternalLink size={15} />}
          >
            {t('common.openHousehold')}
          </Button>
        )}
      </div>
    </Card>
  );
};
