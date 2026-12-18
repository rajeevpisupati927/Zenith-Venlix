import React from 'react';
import { BookOpen, Bot, PhoneCall, ShieldAlert, User } from 'lucide-react';
import { ChatMessageItem } from '../../types/domain';
import { t } from '../../i18n/strings';
import { formatTime } from '../../utils/formatDate';
import { Banner, renderInlineMarkdown, TechnicalDetails } from '../common';
import { RefusalCard } from '../alerts/RefusalCard';

interface ChatMessageProps {
  message: ChatMessageItem;
  onInspectSection?: (sectionId: string) => void;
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

export const ChatMessage: React.FC<ChatMessageProps> = ({ message, onInspectSection }) => {
  const isUser = message.sender === 'user';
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
            </div>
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
