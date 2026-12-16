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
  FormattedProtocolText,
  LoadingSkeleton,
  Modal,
  VoiceReviewPanel,
  VoiceTriggerButton,
  useOfflineVoice,
} from '../../components/common';
import { ChatMessage } from '../../components/dashboard/ChatMessage';

export const AIAssistantPage: React.FC = () => {
  const { messages, sending, error, health, isPreviewMode, sendMessage, clearHistory } = useAI();
  const [input, setInput] = useState('');
  const voice = useOfflineVoice({
    currentValue: input,
    onInsertTranscript: (nextValue) => setInput(nextValue),
    disabled: sending,
  });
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Integration Status Banner */}
      <Card
        padding={14}
        style={{
          background: 'var(--accent-gradient-soft)',
          borderColor: 'var(--accent-soft-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 220 }}>
          <Info size={18} style={{ flexShrink: 0, marginTop: 2, color: 'var(--text-heading)' }} />
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-heading)', display: 'block' }}>
              {isPreviewMode
                ? 'AI Health Assistant — UI Preview Mode (Backend Pending)'
                : health?.status === 'pending_native_ai'
                  ? 'AI Health Assistant — On-Device Native AI Pending (Akhil)'
                  : health?.service === 'swasthya-saathi-ai-native'
                    ? health.status === 'ok'
                      ? 'AI Health Assistant — On-Device Offline RAG'
                      : health.status === 'loading'
                        ? 'AI Health Assistant — Loading On-Device Models'
                        : 'AI Health Assistant — On-Device Model Error'
                    : 'AI Health Assistant — Live /v1/ask Endpoint'}
            </strong>
            {isPreviewMode
              ? 'Akhil’s POST /v1/ask and GET /v1/sections/{id} services are not yet connected. Preview responses validate chat, citation, escalation, and refusal layouts without generating clinical medical advice.'
              : health?.status === 'pending_native_ai' || health?.service === 'swasthya-saathi-ai-native'
                ? String(health.note || `On-device status: ${health.status}`)
                : `Backend status: ${health?.status || 'checking...'}`}
          </div>
        </div>

        {messages.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={clearHistory}
            leftIcon={<Trash2 size={14} />}
          >
            Clear History
          </Button>
        )}
      </Card>

      {/* Chat Container */}
      <Card
        padding={16}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          minHeight: '58vh',
          maxHeight: '72vh',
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

        {/* Input Form + Offline Telugu Voice Review */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <VoiceReviewPanel
            status={voice.status}
            livePartial={voice.livePartial}
            draftTranscript={voice.draftTranscript}
            errorMsg={voice.errorMsg}
            onChangeDraft={voice.setDraftTranscript}
            onConfirmInsert={voice.handleConfirmInsert}
            onRetry={() => void voice.handleStart()}
            onDiscard={voice.handleDiscard}
          />
          <form
            onSubmit={handleSend}
            style={{
              display: 'flex',
              gap: 10,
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
            <VoiceTriggerButton
              compact
              status={voice.status}
              disabled={voice.disabled}
              label="Telugu Voice Input"
              onStart={() => void voice.handleStart()}
              onStop={() => void voice.handleStop()}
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
        </div>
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
