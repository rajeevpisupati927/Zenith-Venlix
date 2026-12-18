import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageSquareShare,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import {
  getConfiguredHospitalPhone,
  HOSPITAL_PHONE_MISSING_LABEL,
  SAMPLE_HOSPITAL_LABEL,
} from '../../config/emergencyContacts';
import {
  callHospitalDirect,
  EmergencyCallOutcome,
  openCallPermissionSettings,
  SimEmergencyCallState,
} from '../../services/phone/emergencyCallService';
import { humanize, t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import { buildCaseEmergencySms, buildEmergencySmsLaunchUri } from '../../utils/referralSms';
import {
  ChandrapuriVillage,
  persistConfirmedVillage,
  resolveEmergencyVillageAndMessage,
} from '../../utils/villageEmergencyMessages';
import { BottomSheet, Button, ListRow, StatusChip, TechnicalDetails } from '../common';

interface AlertCardProps {
  alert: EscalationAlertItem;
  ashaId?: string;
  onStatusChange?: (id: string, nextStatus: AlertStatus) => void;
  onOpenHousehold?: (householdId: string) => void;
  divider?: boolean;
}

export const AlertCard: React.FC<AlertCardProps> = ({
  alert,
  ashaId,
  onStatusChange,
  onOpenHousehold,
  divider = true,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);
  const [callingHospital, setCallingHospital] = useState(false);
  const [callState, setCallState] = useState<SimEmergencyCallState>('Ready');
  const [callOutcome, setCallOutcome] = useState<EmergencyCallOutcome | null>(null);
  const [confirmedVillage, setConfirmedVillage] = useState<ChandrapuriVillage | null>(null);

  const isCritical = alert.severity === 'critical';
  const isHighOrMod = alert.severity === 'high' || alert.severity === 'moderate';
  const showReferralSms =
    alert.severity === 'critical' || alert.severity === 'high' || alert.status === 'referred';

  const villageResolution = showReferralSms
    ? resolveEmergencyVillageAndMessage({
        ashaId,
        householdVillage: alert.village,
        confirmedVillage,
      })
    : null;

  const referralSms = showReferralSms
    ? buildCaseEmergencySms({
        patientName: alert.member_name,
        memberId: alert.member_id,
        householdId: alert.household_id,
        village: alert.village,
        dangerSign: alert.title,
        sectionIds: alert.source_section ? [alert.source_section] : undefined,
        ashaId,
      })
    : null;

  const hospitalPhone = getConfiguredHospitalPhone();

  const handleCallHospital = async () => {
    if (callingHospital) return;
    if (!hospitalPhone) {
      setCallState('Call Failed');
      setCallOutcome({
        launched: false,
        mode: 'failed',
        uiState: 'Call Failed',
        canDirectCall: false,
        audioInjectionSupported: false,
        message: HOSPITAL_PHONE_MISSING_LABEL,
      });
      return;
    }
    if (!villageResolution?.resolved) {
      setCallState('Call Failed');
      setCallOutcome({
        launched: false,
        mode: 'failed',
        uiState: 'Call Failed',
        canDirectCall: false,
        audioInjectionSupported: false,
        message: villageResolution?.errorReason || 'Select and confirm emergency village first.',
      });
      return;
    }
    setCallingHospital(true);
    setCallState('Calling');
    setCallOutcome(null);
    try {
      const outcome = await callHospitalDirect(hospitalPhone);
      setCallOutcome(outcome);
      setCallState(outcome.uiState);
    } finally {
      window.setTimeout(() => setCallingHospital(false), 700);
    }
  };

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

          {referralSms && (
            <div className="ss-danger-card" style={{ gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--status-danger-fg)' }}>
                  SIM Emergency Call &amp; SMS · {callState}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {SAMPLE_HOSPITAL_LABEL}: {hospitalPhone || HOSPITAL_PHONE_MISSING_LABEL}
                </span>
              </div>

              {villageResolution && !villageResolution.resolved && (
                <div className="ss-chips-row">
                  <span style={{ fontSize: 12, color: 'var(--status-danger-fg)', fontWeight: 600 }}>
                    {villageResolution.errorReason}
                  </span>
                  {villageResolution.candidateVillages.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className="ss-btn ss-btn-sm ss-btn-secondary"
                      onClick={() => {
                        setConfirmedVillage(v);
                        persistConfirmedVillage(ashaId, v);
                      }}
                    >
                      Confirm: {v}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ss-btn ss-btn-sm"
                  disabled={callingHospital || !hospitalPhone}
                  onClick={() => void handleCallHospital()}
                  style={{
                    background: 'var(--status-error-solid-bg)',
                    color: 'var(--status-error-solid-text)',
                    borderColor: 'var(--status-error-solid-bg)',
                  }}
                >
                  <PhoneCall size={15} strokeWidth={1.75} />
                  <span>{!hospitalPhone ? HOSPITAL_PHONE_MISSING_LABEL : callingHospital ? 'Calling...' : 'Call Hospital'}</span>
                </button>
                {hospitalPhone ? (
                  <a
                    href={buildEmergencySmsLaunchUri(referralSms, hospitalPhone)}
                    className="ss-btn ss-btn-sm ss-btn-secondary"
                    style={{ textDecoration: 'none' }}
                  >
                    <MessageSquareShare size={15} strokeWidth={1.75} />
                    <span>Open SMS</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="ss-btn ss-btn-sm ss-btn-secondary"
                  >
                    <MessageSquareShare size={15} strokeWidth={1.75} />
                    <span>{HOSPITAL_PHONE_MISSING_LABEL}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ss-btn ss-btn-sm ss-btn-ghost"
                  onClick={() => void handleCopySms()}
                >
                  {copiedSms ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedSms ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {callOutcome && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span>
                    {callOutcome.uiState === 'Manual Message Required'
                      ? 'CALL CONNECTED — MANUAL MESSAGE REQUIRED: '
                      : `${callOutcome.uiState}: `}
                    {callOutcome.message}
                  </span>
                  {callOutcome.mode === 'dialer_fallback' && (
                    <button
                      type="button"
                      className="ss-btn ss-btn-sm ss-btn-secondary"
                      onClick={() => void openCallPermissionSettings()}
                    >
                      App Settings
                    </button>
                  )}
                </div>
              )}

              <TechnicalDetails label="Emergency SMS message">
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  {referralSms}
                </pre>
              </TechnicalDetails>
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
