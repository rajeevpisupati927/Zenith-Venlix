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
          fontSize: 11.5,
          color: 'var(--text-muted)',
        }}
      >
        {isUser ? (
          <User size={13} />
        ) : (
          <Bot size={13} style={{ color: 'var(--ai-accent)' }} />
        )}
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
          maxWidth: 'min(680px, 92%)',
          padding: '12px 15px',
          borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
          background: isUser ? 'var(--btn-primary-bg)' : 'var(--bg-surface)',
          color: isUser ? 'var(--btn-primary-text)' : 'var(--text-primary)',
          border: isUser ? '1px solid var(--btn-primary-border)' : '1px solid var(--ai-border)',
          borderLeft: isUser ? undefined : '3px solid var(--ai-accent)',
          boxShadow: 'var(--shadow-card)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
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

        {!isUser && message.refused ? (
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
        ) : (
          <p style={{ fontSize: 14.5, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
            {isUser ? message.text : renderInlineMarkdown(message.text, message.id)}
          </p>
        )}

        {!isUser && message.cited_section_ids && message.cited_section_ids.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Citations:</span>
            {message.cited_section_ids.map((secId) => (
              <button
                key={secId}
                type="button"
                className="ss-badge ss-badge-soft"
                onClick={() => onInspectSection?.(secId)}
                style={{ cursor: onInspectSection ? 'pointer' : 'default' }}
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
            color: isUser ? 'rgba(255,255,255,0.78)' : 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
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
