import React from 'react';
import { AlertTriangle, BookOpen, Bot, User } from 'lucide-react';
import { ChatMessageItem } from '../../types/domain';
import { renderInlineMarkdown } from '../common';
import { RefusalCard } from '../alerts/RefusalCard';

interface ChatMessageProps {
  message: ChatMessageItem;
  onInspectSection?: (sectionId: string) => void;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message, onInspectSection }) => {
  const isUser = message.sender === 'user';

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
        {isUser ? <User size={12.5} /> : <Bot size={12.5} style={{ color: 'var(--accent-primary)' }} />}
        <span>{isUser ? 'You (ASHA Worker)' : 'MedShield Assistant'}</span>
        {!isUser && message.isPreviewOnly && (
          <span className="ss-badge ss-badge-p3" style={{ padding: '2px 7px', fontSize: 10.5 }}>
            UI Preview Only
          </span>
        )}
      </div>

      <div
        style={{
          maxWidth: 'min(680px, 90%)',
          padding: '11px 14px',
          borderRadius: isUser ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
          background: isUser ? 'var(--accent-gradient)' : 'var(--bg-surface)',
          color: isUser ? 'var(--text-on-brand)' : 'var(--text-primary)',
          border: isUser ? 'none' : '1px solid var(--border-subtle)',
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
          {!isUser && typeof message.latency_ms === 'number' && message.latency_ms > 0 && (
            <span>{Math.round(message.latency_ms)} ms</span>
          )}
        </div>
      </div>
    </div>
  );
};
