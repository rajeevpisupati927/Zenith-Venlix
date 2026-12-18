import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  MapPin,
  MessageSquareShare,
  PhoneCall,
  ShieldAlert,
  Square,
  User,
  Volume2,
} from 'lucide-react';
import { ChatMessageItem } from '../../types/domain';
import {
  getConfiguredHospitalPhone,
  HOSPITAL_PHONE_MISSING_LABEL,
} from '../../config/emergencyContacts';
import { authService } from '../../services/auth/authService';
import {
  callHospitalDirect,
  EmergencyCallOutcome,
  getSimCellularStatus,
  isEmergencyCallPluginAvailable,
  openCallPermissionSettings,
  SimCellularStatus,
  SimEmergencyCallState,
} from '../../services/phone/emergencyCallService';
import { t } from '../../i18n/strings';
import { formatTime } from '../../utils/formatDate';
import { buildCaseEmergencySms, buildEmergencySmsLaunchUri } from '../../utils/referralSms';
import {
  ChandrapuriVillage,
  persistConfirmedVillage,
  resolveEmergencyVillageAndMessage,
} from '../../utils/villageEmergencyMessages';
import { Banner, renderInlineMarkdown, TechnicalDetails } from '../common';
import { RefusalCard } from '../alerts/RefusalCard';

interface ChatMessageProps {
  message: ChatMessageItem;
  onInspectSection?: (sectionId: string) => void;
  isSpeaking?: boolean;
  ttsSupported?: boolean;
  onToggleSpeak?: (message: ChatMessageItem) => void;
}

function extractReasonOneLine(text: string): string {
  const cleaned = text
    .replace(/^\[[^\]]+\]\s*/i, '')
    .split(/\r?\n/)[0]
    .trim();
  if (!cleaned) return '';
  const sentenceEnd = cleaned.search(/[.!?]\s/);
  if (sentenceEnd > 0 && sentenceEnd < 120) {
    return cleaned.slice(0, sentenceEnd + 1);
  }
  return cleaned.length > 120 ? `${cleaned.slice(0, 117).trim()}...` : cleaned;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  onInspectSection,
  isSpeaking = false,
  ttsSupported = false,
  onToggleSpeak,
}) => {
  const isUser = message.sender === 'user';
  const [copiedSms, setCopiedSms] = useState(false);
  const [callingHospital, setCallingHospital] = useState(false);
  const [callState, setCallState] = useState<SimEmergencyCallState>('Ready');
  const [callOutcome, setCallOutcome] = useState<EmergencyCallOutcome | null>(null);
  const [simStatus, setSimStatus] = useState<SimCellularStatus | null>(null);
  const [selectedSimSlot, setSelectedSimSlot] = useState<number | undefined>(undefined);
  const [confirmedVillage, setConfirmedVillage] = useState<ChandrapuriVillage | null>(null);

  const sessionUser = authService.restoreSession()?.user;
  const emergencyCtx =
    (message.metadata?.emergency_case_context as Record<string, unknown> | undefined) || {};
  const householdVillage =
    typeof emergencyCtx.village === 'string' ? emergencyCtx.village : null;

  const villageResolution =
    !isUser && message.escalate
      ? resolveEmergencyVillageAndMessage({
          ashaId: sessionUser?.ashaId,
          sessionVillages: sessionUser?.assignedVillages,
          householdVillage,
          confirmedVillage,
        })
      : null;

  useEffect(() => {
    if (isUser || !message.escalate || !isEmergencyCallPluginAvailable()) return;
    let active = true;
    void getSimCellularStatus().then((st) => {
      if (!active) return;
      setSimStatus(st);
      if (st.airplaneMode || !st.simReady) {
        setCallState('No Cellular Service');
      } else if (!st.callPermissionGranted) {
        setCallState('Permission Required');
      } else {
        setCallState('Ready');
      }
      const def = st.simOptions.find((s) => s.isDefaultVoice);
      if (def) setSelectedSimSlot(def.slotIndex);
    });
    return () => {
      active = false;
    };
  }, [isUser, message.escalate]);

  const rawMetaSms =
    typeof message.metadata?.referral_sms === 'string' ? message.metadata.referral_sms.trim() : '';
  const isLegacyCompactSms = rawMetaSms.startsWith('URGENT REFERRAL ->');

  const referralSms =
    !isUser && message.escalate
      ? rawMetaSms && !isLegacyCompactSms
        ? rawMetaSms
        : buildCaseEmergencySms({
            sectionIds: message.cited_section_ids,
            village: villageResolution?.village || householdVillage,
            ashaId: sessionUser?.ashaId,
            language:
              typeof message.metadata?.detected_language === 'string'
                ? message.metadata.detected_language
                : undefined,
          })
      : null;

  const hospitalPhone = getConfiguredHospitalPhone();
  const smsRecipient =
    typeof message.metadata?.referral_sms_recipient === 'string' && message.metadata.referral_sms_recipient.trim()
      ? message.metadata.referral_sms_recipient.trim()
      : hospitalPhone;

  const handleCopySms = async () => {
    if (!referralSms) return;
    try {
      await navigator.clipboard.writeText(referralSms);
      setCopiedSms(true);
      window.setTimeout(() => setCopiedSms(false), 1800);
    } catch {
      // Ignore clipboard failures on locked WebViews
    }
  };

  const handleSelectVillage = (v: ChandrapuriVillage) => {
    setConfirmedVillage(v);
    persistConfirmedVillage(sessionUser?.ashaId, v);
  };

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
    setCallState('Preparing Emergency Call');
    setCallOutcome(null);
    try {
      setCallState('Calling');
      const outcome = await callHospitalDirect(
        hospitalPhone,
        undefined,
        undefined,
        selectedSimSlot,
      );
      setCallOutcome(outcome);
      setCallState(outcome.uiState);
    } finally {
      window.setTimeout(() => setCallingHospital(false), 700);
    }
  };

  const hasEscCitation = Boolean(
    !isUser &&
      !message.escalate &&
      message.cited_section_ids?.some((id) => /^ESC-/i.test(id)),
  );
  const mentions108 = /\b108\b/.test(message.text);
  const dangerTitle = mentions108 ? t('ai.dangerTitle108') : t('ai.dangerTitle');
  const dangerReason = !isUser && message.escalate ? extractReasonOneLine(message.text) : '';

  return (
    <div
      className="ss-msg-enter"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        gap: 6,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 12,
          fontWeight: 500,
          color: 'var(--text-muted)',
          paddingInline: 2,
        }}
      >
        {isUser ? (
          <User size={16} strokeWidth={1.75} />
        ) : (
          <Bot size={16} strokeWidth={1.75} style={{ color: 'var(--ai-accent)' }} />
        )}
        <span>{isUser ? 'You' : t('ai.title')}</span>
        {!isUser && message.isPreviewOnly && (
          <span
            className="ss-badge"
            style={{
              padding: '2px 7px',
              fontSize: 10.5,
              background: 'var(--ai-badge-bg)',
              color: 'var(--ai-badge-text)',
              borderColor: 'var(--ai-border)',
            }}
          >
            {t('ai.badgePreview')}
          </span>
        )}
      </div>

      {/* Safety display rule: ESC citation with escalate=false */}
      {hasEscCitation && (
        <div style={{ maxWidth: 'min(680px, 94%)', width: '100%' }}>
          <Banner variant="info">{t('ai.escBannerInfo')}</Banner>
        </div>
      )}

      <div
        style={{
          maxWidth: 'min(680px, 94%)',
          padding: '12px 14px',
          borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
          background: isUser ? 'var(--btn-primary-bg)' : 'var(--bg-surface)',
          color: isUser ? 'var(--btn-primary-text)' : 'var(--text-primary)',
          border: isUser ? '1px solid var(--btn-primary-border)' : '1px solid var(--ai-border)',
          borderLeft: isUser ? undefined : '3px solid var(--ai-accent)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          overflowWrap: 'break-word',
          wordBreak: 'normal',
        }}
      >
        {/* Danger escalation card */}
        {!isUser && message.escalate && (
          <div className="ss-danger-card" role="alert">
            <div className="ss-danger-card-head">
              <ShieldAlert size={20} strokeWidth={1.75} aria-hidden="true" />
              <strong>{dangerTitle}</strong>
            </div>
            {dangerReason && <p className="ss-danger-card-reason">{dangerReason}</p>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a
                href="tel:108"
                className="ss-btn ss-btn-sm"
                style={{
                  background: 'var(--status-error-solid-bg)',
                  color: 'var(--status-error-solid-text)',
                  borderColor: 'var(--status-error-solid-bg)',
                  textDecoration: 'none',
                }}
              >
                <PhoneCall size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('ai.call108')}</span>
              </a>
              <button
                type="button"
                className="ss-btn ss-btn-sm ss-btn-secondary"
                disabled={callingHospital || !hospitalPhone}
                onClick={() => void handleCallHospital()}
              >
                <PhoneCall size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{!hospitalPhone ? HOSPITAL_PHONE_MISSING_LABEL : callingHospital ? 'Calling...' : 'Call Hospital (SIM)'}</span>
              </button>
              {referralSms && (
                smsRecipient ? (
                  <a
                    href={buildEmergencySmsLaunchUri(referralSms, smsRecipient)}
                    className="ss-btn ss-btn-sm ss-btn-secondary"
                    style={{ textDecoration: 'none' }}
                  >
                    <MessageSquareShare size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Open SMS</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="ss-btn ss-btn-sm ss-btn-secondary"
                  >
                    <MessageSquareShare size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{HOSPITAL_PHONE_MISSING_LABEL}</span>
                  </button>
                )
              )}
            </div>

            {villageResolution && !villageResolution.resolved && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--status-danger-fg)' }}>
                  <MapPin size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {villageResolution.errorReason}
                </span>
                <div className="ss-chips-row">
                  {villageResolution.candidateVillages.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className="ss-btn ss-btn-sm ss-btn-secondary"
                      onClick={() => handleSelectVillage(v)}
                    >
                      Confirm: {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {simStatus && simStatus.dualSimCount > 1 && simStatus.simOptions.length > 1 && (
              <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>SIM:</span>
                <select
                  className="ss-input"
                  value={selectedSimSlot ?? ''}
                  onChange={(e) => setSelectedSimSlot(Number(e.target.value) || undefined)}
                  style={{ fontSize: 12, minHeight: 34, padding: '2px 8px', width: 'auto' }}
                >
                  {simStatus.simOptions.map((s) => (
                    <option key={s.subId} value={s.slotIndex}>
                      SIM {s.slotIndex} ({s.carrierName}{s.isDefaultVoice ? ' · Default' : ''})
                    </option>
                  ))}
                </select>
              </label>
            )}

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

            {referralSms && (
              <TechnicalDetails label={`Emergency SMS & Hospital Contact (${callState})`}>
                <div>Hospital Contact: <code>{hospitalPhone || HOSPITAL_PHONE_MISSING_LABEL}</code></div>
                <pre style={{ margin: '4px 0', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  {referralSms}
                </pre>
                <button
                  type="button"
                  className="ss-btn ss-btn-sm ss-btn-secondary"
                  onClick={() => void handleCopySms()}
                >
                  {copiedSms ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedSms ? 'Copied SMS' : 'Copy SMS'}</span>
                </button>
              </TechnicalDetails>
            )}
          </div>
        )}

        {!isUser && message.refused ? (
          <RefusalCard
            data={{
              id: message.id,
              reason_label: 'Out-of-scope redirect',
              message: message.text,
              redirect_to:
                typeof message.metadata?.redirect_target === 'string'
                  ? message.metadata.redirect_target
                  : 'Medical Officer / Supervising ANM',
              cited_section_ids: message.cited_section_ids,
              isDevelopmentFixture: message.isPreviewOnly,
            }}
          />
        ) : (
          <p style={{ fontSize: 15, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
            {isUser ? message.text : renderInlineMarkdown(message.text, message.id)}
          </p>
        )}

        {!isUser && ttsSupported && message.text && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ss-badge ss-badge-neutral"
              onClick={() => onToggleSpeak?.(message)}
              style={{ cursor: 'pointer', minHeight: 34, padding: '4px 10px' }}
            >
              {isSpeaking ? <Square size={12} /> : <Volume2 size={14} />}
              <span>{isSpeaking ? 'Stop Audio' : 'Listen'}</span>
            </button>
          </div>
        )}

        {!isUser && message.cited_section_ids && message.cited_section_ids.length > 0 && (
          <div className="ss-chips-row" style={{ paddingTop: 2 }}>
            {message.cited_section_ids.map((secId) => (
              <button
                key={secId}
                type="button"
                className="ss-badge ss-badge-soft"
                onClick={() => onInspectSection?.(secId)}
                style={{
                  cursor: onInspectSection ? 'pointer' : 'default',
                  minHeight: 44,
                  padding: '6px 12px',
                  fontSize: 12,
                }}
              >
                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('ai.protocolChip', { id: secId })}</span>
              </button>
            ))}
          </div>
        )}

        <div
          style={{
            fontSize: 11.5,
            fontVariantNumeric: 'tabular-nums',
            color: isUser ? 'var(--text-on-brand-muted)' : 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span className="ss-date-nowrap">{formatTime(message.timestamp)}</span>
        </div>

        {!isUser && (
          <TechnicalDetails label={t('ai.details')}>
            {typeof message.latency_ms === 'number' && message.latency_ms > 0 && (
              <div>Response time: {Math.round(message.latency_ms)} ms</div>
            )}
            <div>Timestamp: <code>{message.timestamp}</code></div>
          </TechnicalDetails>
        )}
      </div>
    </div>
  );
};
