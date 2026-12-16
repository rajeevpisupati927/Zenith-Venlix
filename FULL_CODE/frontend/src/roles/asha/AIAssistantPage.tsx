import React, { useEffect, useRef, useState } from 'react';
import { BotMessageSquare, Info, Send, Sparkles, Trash2 } from 'lucide-react';
import { useAI } from '../../hooks/useAI';
import { aiService } from '../../services/ai/aiService';
import { ProtocolSectionOut } from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ExpandableSection,
  FormattedProtocolText,
  LoadingSkeleton,
  Modal,
} from '../../components/common';
import { ChatMessage } from '../../components/dashboard/ChatMessage';

export const AIAssistantPage: React.FC = () => {
  const { messages, sending, error, health, isPreviewMode, sendMessage, clearHistory } = useAI();
  const [input, setInput] = useState('');
  const [sectionModal, setSectionModal] = useState<{
    sectionId: string;
    loading: boolean;
    data: ProtocolSectionOut | null;
    error: string | null;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || sending) return;
    const text = input;
    setInput('');
    await sendMessage(text);
  };

  const handleInspectSection = async (sectionId: string) => {
    setSectionModal({ sectionId, loading: true, data: null, error: null });
    try {
      const sec = await aiService.getSection(sectionId);
      setSectionModal({ sectionId, loading: false, data: sec, error: null });
    } catch (err) {
      setSectionModal({
        sectionId,
        loading: false,
        data: null,
        error: err instanceof Error ? err.message : 'Unable to fetch protocol section.',
      });
    }
  };

  return (
    <div className="ss-page-stack">
      {/* Compact Top Header + Progressive Integration Status */}
      <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="ss-page-header" style={{ alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
            <BotMessageSquare size={20} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 18 }}>AI Health Assistant</h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Protocol-grounded guidance with automatic danger-sign escalation
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              className={
                isPreviewMode || health?.status === 'pending_native_ai'
                  ? 'ss-badge ss-badge-warning'
                  : health?.status === 'ok'
                    ? 'ss-badge ss-badge-success'
                    : 'ss-badge ss-badge-info'
              }
            >
              {isPreviewMode
                ? 'UI Preview'
                : health?.status === 'pending_native_ai'
                  ? 'Native AI Pending'
                  : `API: ${health?.status || 'checking'}`}
            </span>

            {messages.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={clearHistory}
                leftIcon={<Trash2 size={14} />}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {(isPreviewMode || health?.status === 'pending_native_ai') && (
          <ExpandableSection
            title="Integration & Safety Notice"
            subtitle="View backend connection status details"
            icon={<Info size={15} />}
          >
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {isPreviewMode
                ? 'Akhil’s POST /v1/ask and GET /v1/sections/{id} services are not yet connected. Preview responses validate chat, citation, escalation, and refusal layouts without generating clinical medical advice.'
                : String(health?.note || 'Waiting for Akhil’s native on-device AI plugin.')}
            </p>
          </ExpandableSection>
        )}
      </Card>

      {/* Chat Container */}
      <Card
        padding={16}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          minHeight: 'clamp(360px, 56dvh, 580px)',
          maxHeight: '72dvh',
        }}
      >
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            paddingRight: 4,
          }}
        >
          {messages.length === 0 ? (
            <div style={{ margin: 'auto 0' }}>
              <EmptyState
                icon={<BotMessageSquare size={24} />}
                title="Protocol & Field Guidance Assistant"
                description={
                  isPreviewMode
                    ? 'Ask a sample question or trigger a UI preview layout below. Real clinical answers require connecting POST /v1/ask.'
                    : 'Ask a frontline protocol question in English or Hinglish. Answers cite the official protocol sections.'
                }
                action={
                  isPreviewMode ? (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Sparkles size={14} />}
                        onClick={() => void sendMessage('3rd ANC kab hota hai?')}
                      >
                        Sample Question Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void sendMessage('[preview:escalation] Sample danger sign layout')}
                      >
                        Preview Escalation UI
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void sendMessage('[preview:refusal] Sample refusal card layout')}
                      >
                        Preview Refusal Card
                      </Button>
                    </div>
                  ) : undefined
                }
              />
            </div>
          ) : (
            messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                onInspectSection={handleInspectSection}
              />
            ))
          )}

          {sending && (
            <div style={{ maxWidth: 320 }}>
              <LoadingSkeleton rows={1} height={56} />
            </div>
          )}

          {error && (
            <ErrorState
              title="AI service request failed"
              message={error}
            />
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSend}
          style={{
            display: 'flex',
            gap: 10,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
            alignItems: 'center',
          }}
        >
          <input
            type="text"
            className="ss-input"
            placeholder={
              isPreviewMode
                ? 'Type a question to preview chat UI (no AI backend connected)...'
                : 'Ask a protocol question (e.g. 3rd ANC kab hota hai?)...'
            }
            aria-label="Ask Swasthya Saathi AI Assistant"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
            style={{ flex: 1, minWidth: 0 }}
          />
          <Button
            type="submit"
            disabled={!input.trim() || sending}
            loading={sending}
            leftIcon={<Send size={16} />}
          >
            Send
          </Button>
        </form>
      </Card>

      {/* Protocol Section Modal */}
      <Modal
        open={Boolean(sectionModal)}
        onClose={() => setSectionModal(null)}
        title={sectionModal ? `Protocol Section ${sectionModal.sectionId}` : ''}
        footer={<Button onClick={() => setSectionModal(null)}>Close</Button>}
      >
        {sectionModal?.loading && <LoadingSkeleton rows={2} height={54} />}
        {sectionModal && !sectionModal.loading && sectionModal.error && (
          <ErrorState title="Unable to load section" message={sectionModal.error} />
        )}
        {sectionModal && !sectionModal.loading && sectionModal.data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(sectionModal.data.title || sectionModal.data.document) && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  paddingBottom: 8,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                {sectionModal.data.title && (
                  <strong style={{ fontSize: 15.5, color: 'var(--text-heading)' }}>
                    {sectionModal.data.title}
                  </strong>
                )}
                {sectionModal.data.document && (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Source: {sectionModal.data.document.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            )}
            <FormattedProtocolText content={sectionModal.data.content} />
          </div>
        )}
      </Modal>
    </div>
  );
};
