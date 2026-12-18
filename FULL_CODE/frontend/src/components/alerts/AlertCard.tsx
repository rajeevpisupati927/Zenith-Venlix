import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, ChevronRight, ExternalLink, ShieldAlert } from 'lucide-react';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { humanize, t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import { BottomSheet, Button, ListRow, StatusChip, TechnicalDetails } from '../common';

interface AlertCardProps {
  alert: EscalationAlertItem;
  onStatusChange?: (id: string, nextStatus: AlertStatus) => void;
  onOpenHousehold?: (householdId: string) => void;
  divider?: boolean;
}

export const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  onStatusChange,
  onOpenHousehold,
  divider = true,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);

  const isCritical = alert.severity === 'critical';
  const isHighOrMod = alert.severity === 'high' || alert.severity === 'moderate';
  const edge = isCritical ? 'danger' : isHighOrMod ? 'warn' : 'none';
  const severityVariant = isCritical ? 'danger' : isHighOrMod ? 'warn' : 'info';

  const personTitle = alert.member_name || alert.title;
  const reasonSubtitle = alert.member_name ? alert.title : alert.description;
  const captionText = [alert.village, formatDay(alert.recorded_at)].filter(Boolean).join(' · ');

  const leadingIcon = (
    <span
      style={{
        width: 40,
        height: 40,
        borderRadius: 'var(--radius-control)',
        background: isCritical
          ? 'var(--status-danger-bg)'
          : isHighOrMod
            ? 'var(--status-warn-bg)'
            : 'var(--status-info-bg)',
        color: isCritical
          ? 'var(--status-danger-fg)'
          : isHighOrMod
            ? 'var(--status-warn-fg)'
            : 'var(--status-info-fg)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {isCritical ? (
        <ShieldAlert size={20} strokeWidth={1.75} />
      ) : (
        <AlertTriangle size={20} strokeWidth={1.75} />
      )}
    </span>
  );

  const statusTrailing =
    alert.status === 'acknowledged' ? (
      <span className="ss-seen-label">
        <Check size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('status.seen')}</span>
      </span>
    ) : alert.status === 'referred' ? (
      <StatusChip variant="success">{t('status.referred')}</StatusChip>
    ) : undefined;

  return (
    <>
      <div className={`ss-alert-row ${divider ? 'ss-list-row--divider' : ''}`.trim()}>
        <div className="ss-alert-row-main">
          <ListRow
            leading={leadingIcon}
            title={personTitle}
            subtitle={reasonSubtitle}
            caption={<span className="ss-date-nowrap">{captionText}</span>}
            edge={edge}
            trailing={statusTrailing}
            divider={false}
            onClick={() => setSheetOpen(true)}
            ariaLabel={`${personTitle}, ${reasonSubtitle}`}
          />
        </div>

        {alert.household_id && (
          <Link
            to={`/asha/households/${alert.household_id}`}
            className="ss-alert-chevron-btn"
            aria-label={t('common.openHousehold')}
            title={t('common.openHousehold')}
          >
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={personTitle}
        subtitle={reasonSubtitle}
        footer={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {alert.status === 'open' && onStatusChange && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onStatusChange(alert.id, 'acknowledged')}
                leftIcon={<Check size={16} strokeWidth={1.75} />}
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
            {alert.household_id && onOpenHousehold && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const hhId = alert.household_id!;
                  setSheetOpen(false);
                  onOpenHousehold(hhId);
                }}
                leftIcon={<ExternalLink size={16} strokeWidth={1.75} />}
              >
                {t('common.openHousehold')}
              </Button>
            )}
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ss-chips-row">
            <StatusChip variant={severityVariant}>{humanize(alert.severity)}</StatusChip>
            {alert.status === 'acknowledged' ? (
              <span className="ss-seen-label">
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('status.seen')}</span>
              </span>
            ) : (
              <StatusChip variant={alert.status === 'referred' ? 'success' : 'warn'}>
                {humanize(alert.status)}
              </StatusChip>
            )}
            <span className="ss-date-nowrap" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {formatDay(alert.recorded_at)} · {formatTime(alert.recorded_at)}
            </span>
          </div>

          <p style={{ fontSize: 14.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
            {alert.description}
          </p>

          {alert.recommended_action && (
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text-heading)' }}>What to do:</strong>{' '}
              {alert.recommended_action}
            </div>
          )}

          <TechnicalDetails>
            <div>Trigger source: <code>{humanize(alert.trigger_source)}</code></div>
            {alert.member_id && <div>Member ID: <code>{alert.member_id}</code></div>}
            {alert.household_id && <div>Household ID: <code>{alert.household_id}</code></div>}
            {alert.source_section && <div>Protocol section: <code>{alert.source_section}</code></div>}
            <div>Recorded timestamp: <code>{alert.recorded_at}</code></div>
          </TechnicalDetails>
        </div>
      </BottomSheet>
    </>
  );
};
