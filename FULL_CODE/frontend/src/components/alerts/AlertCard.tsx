import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquareShare,
  ShieldAlert,
} from 'lucide-react';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { buildCompactReferralSms, buildSmsLaunchUri } from '../../utils/referralSms';
import { Button, Card } from '../common';

interface AlertCardProps {
  alert: EscalationAlertItem;
  ashaId?: string;
  onStatusChange?: (id: string, nextStatus: AlertStatus) => void;
  onOpenHousehold?: (householdId: string) => void;
}

export const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  ashaId,
  onStatusChange,
  onOpenHousehold,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);
  const detailsId = useId();
  const isCritical = alert.severity === 'critical';
  const isHighOrMod = alert.severity === 'high' || alert.severity === 'moderate';

  const showReferralSms =
    alert.severity === 'critical' || alert.severity === 'high' || alert.status === 'referred';
  const referralSms = showReferralSms
    ? buildCompactReferralSms({
        sectionIds: alert.source_section ? [alert.source_section] : undefined,
        ashaId,
        village: alert.village,
        memberId: alert.member_id,
        summaryHint: alert.title,
      })
    : null;

  const handleCopySms = async () => {
    if (!referralSms) return;
    try {
      await navigator.clipboard.writeText(referralSms);
      setCopiedSms(true);
      window.setTimeout(() => setCopiedSms(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const severityBadgeClass = isCritical
    ? 'ss-badge ss-badge-p1'
    : isHighOrMod
      ? 'ss-badge ss-badge-warning'
      : 'ss-badge ss-badge-info';

  const statusBadgeClass =
    alert.status === 'referred' || alert.status === 'resolved'
      ? 'ss-badge ss-badge-success'
      : alert.status === 'acknowledged'
        ? 'ss-badge ss-badge-info'
        : 'ss-badge ss-badge-warning';

  return (
    <Card
      padding={16}
      style={{
        borderLeft: isCritical
          ? '4px solid var(--status-error-solid-bg)'
          : isHighOrMod
            ? '4px solid var(--status-warning-text)'
            : '4px solid var(--accent-primary)',
        background: isCritical ? 'var(--status-error-bg)' : undefined,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: isCritical
                ? 'var(--status-error-solid-bg)'
                : isHighOrMod
                  ? 'var(--status-warning-bg)'
                  : 'var(--status-info-bg)',
              color: isCritical
                ? 'var(--status-error-solid-text)'
                : isHighOrMod
                  ? 'var(--status-warning-text)'
                  : 'var(--status-info-text)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isCritical ? <ShieldAlert size={18} /> : <AlertTriangle size={18} />}
          </span>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: 15.5, overflowWrap: 'anywhere' }}>{alert.title}</h3>
            <div
              style={{
                fontSize: 12.5,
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
                  <MapPin size={12} />
                  {alert.village}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className={severityBadgeClass}>{alert.severity.toUpperCase()}</span>
          <span className={statusBadgeClass}>{alert.status.toUpperCase()}</span>
          {alert.isDevelopmentFixture && (
            <span className="ss-badge ss-badge-neutral">Dev Preview</span>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
            <p style={{ fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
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

            <div className="ss-neu-inset" style={{ padding: 12 }}>
              <div className="ss-kv-grid">
                <div>
                  <div className="ss-kv-label">Trigger Source</div>
                  <div className="ss-kv-value">{alert.trigger_source}</div>
                </div>
                {alert.member_id && (
                  <div>
                    <div className="ss-kv-label">Member ID</div>
                    <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                      {alert.member_id}
                    </div>
                  </div>
                )}
                {alert.source_section && (
                  <div>
                    <div className="ss-kv-label">Protocol Section</div>
                    <div className="ss-kv-value">{alert.source_section}</div>
                  </div>
                )}
                <div>
                  <div className="ss-kv-label">Recorded</div>
                  <div className="ss-kv-value">
                    {new Date(alert.recorded_at).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {referralSms && (
              <div
                className="ss-neu-inset"
                style={{ padding: '9px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-heading)' }}>
                    Compact Referral SMS ({alert.status === 'referred' ? 'Queued / Ready' : '2G Draft'})
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {referralSms.length}/160 chars
                  </span>
                </div>
                <p style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', margin: 0, color: 'var(--text-primary)' }}>
                  {referralSms}
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a
                    href={buildSmsLaunchUri(referralSms)}
                    className="ss-badge ss-badge-p1"
                    style={{ textDecoration: 'none', padding: '4px 10px', fontSize: 11.5 }}
                  >
                    <MessageSquareShare size={12} /> Open SMS App
                  </a>
                  <button
                    type="button"
                    className="ss-badge ss-badge-neutral"
                    onClick={() => void handleCopySms()}
                    style={{ cursor: 'pointer', padding: '4px 10px', fontSize: 11.5 }}
                  >
                    {copiedSms ? <Check size={12} /> : <Copy size={12} />}
                    {copiedSms ? 'Copied' : 'Copy SMS'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {alert.status === 'open' && onStatusChange && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onStatusChange(alert.id, 'acknowledged')}
                  leftIcon={<CheckCircle2 size={14} />}
                >
                  Acknowledge
                </Button>
              )}
              {alert.status !== 'referred' && onStatusChange && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onStatusChange(alert.id, 'referred')}
                >
                  Mark Referred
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
          gap: 10,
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
          onClick={() => setExpanded((prev) => !prev)}
          rightIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        >
          {expanded ? 'Hide Details' : 'View Details'}
        </Button>

        {alert.household_id && onOpenHousehold && (
          <Button
            type="button"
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
