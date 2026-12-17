import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Bot, Check, Copy, MessageSquareShare, Square, User, Volume2 } from 'lucide-react';
import { ChatMessageItem } from '../../types/domain';
import { buildCompactReferralSms, buildSmsLaunchUri } from '../../utils/referralSms';
import { renderInlineMarkdown } from '../common';
import { RefusalCard } from '../alerts/RefusalCard';

interface ChatMessageProps {
  message: ChatMessageItem;
  onInspectSection?: (sectionId: string) => void;
  isSpeaking?: boolean;
  ttsSupported?: boolean;
  onToggleSpeak?: (message: ChatMessageItem) => void;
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

  const referralSms =
    !isUser && message.escalate
      ? typeof message.metadata?.referral_sms === 'string' && message.metadata.referral_sms.trim()
        ? message.metadata.referral_sms.trim()
        : buildCompactReferralSms({
            sectionIds: message.cited_section_ids,
            summaryHint: message.text,
          })
      : null;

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

  return (
    <div
      className="ss-msg-enter"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        gap: 5,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11.5,
          fontWeight: 500,
          color: 'var(--text-muted)',
          paddingInline: 2,
        }}
      >
        {isUser ? <User size={12.5} /> : <Bot size={12.5} style={{ color: 'var(--ai-accent)' }} />}
        <span>{isUser ? 'You (ASHA Worker)' : 'MedShield AI Assistant'}</span>
        {!isUser && !message.isPreviewOnly && (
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
            AI Guidance
          </span>
        )}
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
            AI UI Preview
          </span>
        )}
      </div>

      <div
        style={{
          maxWidth: 'min(680px, 90%)',
          padding: '11px 14px',
          borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
          background: isUser ? 'var(--btn-primary-bg)' : 'var(--bg-surface)',
          color: isUser ? 'var(--btn-primary-text)' : 'var(--text-primary)',
          border: isUser ? '1px solid var(--btn-primary-border)' : '1px solid var(--ai-border)',
          borderLeft: isUser ? undefined : '3px solid var(--ai-accent)',
          boxShadow: 'var(--shadow-card)',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
      >
        {!isUser && message.escalate && (
          <div
            role="alert"
            style={{
              padding: '8px 11px',
              borderRadius: 10,
              background: 'var(--priority-1-bg)',
              color: 'var(--priority-1-text)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            <AlertTriangle size={15} />
            <span>DANGER SIGN ESCALATION — REFER TO ANM / DISTRICT HOSPITAL</span>
          </div>
        )}

        <p style={{ fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
          {isUser ? message.text : renderInlineMarkdown(message.text, message.id)}
        </p>

        {!isUser && message.refused && (
          <RefusalCard
            data={{
              id: message.id,
              reason_label: 'Out of Scope Redirect',
              message: message.text,
              redirect_to:
                typeof message.metadata?.redirect_target === 'string'
                  ? message.metadata.redirect_target
                  : 'Medical Officer / Supervising ANM',
              cited_section_ids: message.cited_section_ids,
              isDevelopmentFixture: message.isPreviewOnly,
            }}
          />
        )}

        {!isUser && message.cited_section_ids && message.cited_section_ids.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 2 }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' }}>Citations:</span>
            {message.cited_section_ids.map((secId) => (
              <button
                key={secId}
                type="button"
                className="ss-badge ss-badge-soft"
                onClick={() => onInspectSection?.(secId)}
                style={{
                  cursor: onInspectSection ? 'pointer' : 'default',
                  minHeight: 28,
                  padding: '3px 9px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                }}
              >
                <BookOpen size={11} />
                <span>{secId}</span>
              </button>
            ))}
          </div>
        )}

        {referralSms && (
          <div
            className="ss-neu-inset"
            style={{
              padding: '9px 11px',
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              border: '1px solid var(--priority-1-border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--text-heading)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <MessageSquareShare size={12.5} />
                Compact Referral SMS ({message.metadata?.referral_sms_status === 'queued' ? 'Queued Offline' : '2G Ready'})
              </span>
              <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                {referralSms.length}/160 chars
              </span>
            </div>
            <p
              style={{
                fontSize: 11.5,
                lineHeight: 1.4,
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-primary)',
                margin: 0,
              }}
            >
              {referralSms}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <a
                href={buildSmsLaunchUri(referralSms)}
                className="ss-badge ss-badge-p1"
                style={{
                  textDecoration: 'none',
                  padding: '4px 10px',
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <MessageSquareShare size={11.5} />
                Open SMS App
              </a>
              <button
                type="button"
                className="ss-badge ss-badge-neutral"
                onClick={() => void handleCopySms()}
                style={{
                  cursor: 'pointer',
                  padding: '4px 10px',
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                {copiedSms ? <Check size={11.5} /> : <Copy size={11.5} />}
                {copiedSms ? 'Copied' : 'Copy SMS'}
              </button>
            </div>
          </div>
        )}

        <div
          style={{
            fontSize: 11,
            fontVariantNumeric: 'tabular-nums',
            color: isUser ? 'rgba(255,255,255,0.78)' : 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>
            {new Date(message.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {!isUser && typeof message.latency_ms === 'number' && message.latency_ms > 0 && (
              <span>{Math.round(message.latency_ms)} ms</span>
            )}
            {!isUser && ttsSupported && onToggleSpeak && (
              <button
                type="button"
                className="ss-badge ss-badge-neutral"
                aria-label={isSpeaking ? 'Stop reading answer aloud' : 'Read answer aloud'}
                onClick={() => onToggleSpeak(message)}
                style={{
                  cursor: 'pointer',
                  padding: '3px 9px',
                  fontSize: 11,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  minHeight: 26,
                }}
              >
                {isSpeaking ? <Square size={10.5} /> : <Volume2 size={12} />}
                <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
