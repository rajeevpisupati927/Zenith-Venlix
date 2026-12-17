import React, { useEffect, useRef, useState } from 'react';
import {
  BotMessageSquare,
  ChevronDown,
  ChevronUp,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAI } from '../../hooks/useAI';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import { aiService } from '../../services/ai/aiService';
import { offlineVoiceService } from '../../services/voice/offlineVoiceService';
import { ChatMessageItem, ProtocolSectionOut } from '../../types/domain';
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
  const isKeyboardOpen = useKeyboardOpen();
  const [input, setInput] = useState('');
  const [showBannerDetails, setShowBannerDetails] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const ttsSupported = offlineVoiceService.isTtsSupported();
  const voice = useOfflineVoice({
    currentValue: input,
    onInsertTranscript: (nextValue) => setInput(nextValue),
    disabled: sending,
  });

  useEffect(() => {
    const subPromise = offlineVoiceService.onTtsDone(() => {
      setSpeakingMessageId(null);
    });
    return () => {
      void offlineVoiceService.stopSpeaking();
      void subPromise?.then((h) => h.remove());
    };
  }, []);

  const handleToggleSpeak = async (msg: ChatMessageItem) => {
    setTtsNotice(null);
    if (speakingMessageId === msg.id) {
      await offlineVoiceService.stopSpeaking();
      setSpeakingMessageId(null);
      return;
    }
    try {
      setSpeakingMessageId(msg.id);
      const detLang = typeof msg.metadata?.detected_language === 'string' ? msg.metadata.detected_language : '';
      const ttsLocale =
        detLang === 'telugu_script'
          ? 'te-IN'
          : detLang === 'hindi_script' || detLang === 'marathi_script'
            ? 'hi-IN'
            : 'en-IN';
      await offlineVoiceService.speak(msg.text, ttsLocale);
    } catch (err) {
      setSpeakingMessageId(null);
      setTtsNotice(
        err instanceof Error ? err.message : 'Offline voice playback is unavailable on this device.',
      );
    }
  };
  const [sectionModal, setSectionModal] = useState<{
    sectionId: string;
    loading: boolean;
    data: ProtocolSectionOut | null;
    error: string | null;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    if (!isKeyboardOpen) return;
    const timer = window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isKeyboardOpen]);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(92, Math.max(44, el.scrollHeight))}px`;
  }, [input]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || sending) return;
    const text = input;
    setInput('');
    await sendMessage(text);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      // Preserve desktop Enter-to-send without interfering with Shift+Enter multiline
      if (window.innerWidth > 920) {
        e.preventDefault();
        void handleSend();
      }
    }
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

  const statusTitle = isPreviewMode
    ? 'AI Health Assistant — UI Preview Mode'
    : health?.status === 'pending_native_ai'
      ? 'AI Health Assistant — Native AI Pending'
      : health?.service === 'swasthya-saathi-ai-native'
        ? health.status === 'ok'
          ? 'AI Health Assistant — On-Device Offline RAG'
          : health.status === 'loading'
            ? 'AI Health Assistant — Loading Models...'
            : 'AI Health Assistant — On-Device Error'
        : 'AI Health Assistant — Live /v1/ask Endpoint';

  const statusDetails = isPreviewMode
    ? 'Akhil’s POST /v1/ask and GET /v1/sections/{id} services are not yet connected. Preview responses validate chat, citation, escalation, and refusal layouts without generating clinical medical advice.'
    : health?.status === 'pending_native_ai' || health?.service === 'swasthya-saathi-ai-native'
      ? String(health.note || `On-device status: ${health.status}`)
      : `Backend status: ${health?.status || 'checking...'}`;

  const isAlertBanner =
    health?.status === 'error' ||
    health?.status === 'model_missing' ||
    health?.status === 'pending_native_ai';

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: isKeyboardOpen ? 6 : 8,
        overflow: 'hidden',
      }}
    >
      {/* Compact Collapsible Integration Status Banner */}
      <Card
        padding={isKeyboardOpen ? 8 : 10}
        style={{
          flexShrink: 0,
          borderColor: 'var(--ai-border)',
          borderTop: '3px solid var(--ai-accent)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: 'var(--ai-surface)',
                border: '1px solid var(--ai-border)',
                color: 'var(--ai-accent)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <BotMessageSquare size={16} />
            </span>
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                flexShrink: 0,
                background: isAlertBanner
                  ? 'var(--priority-1-bg)'
                  : health?.status === 'ok'
                    ? 'var(--ai-accent)'
                    : 'var(--accent-primary)',
                boxShadow:
                  health?.status === 'ok'
                    ? '0 0 0 3px rgba(0, 180, 216, 0.22)'
                    : undefined,
              }}
            />
            <strong
              style={{
                fontSize: 13,
                color: 'var(--text-heading)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {statusTitle}
            </strong>
            <span
              className="ss-badge"
              style={{
                fontSize: 10,
                padding: '2px 7px',
                background: 'var(--ai-badge-bg)',
                color: 'var(--ai-badge-text)',
                borderColor: 'var(--ai-border)',
                flexShrink: 0,
              }}
            >
              {isPreviewMode ? 'UI Preview' : health?.status === 'pending_native_ai' ? 'Pending Native AI' : 'Offline RAG'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-expanded={showBannerDetails || isAlertBanner}
              aria-label={showBannerDetails ? 'Hide AI details' : 'Show AI details'}
              onClick={() => setShowBannerDetails((v) => !v)}
              leftIcon={showBannerDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              style={{
                minHeight: 30,
                padding: '3px 9px',
                fontSize: 12,
                borderRadius: 'var(--radius-pill)',
              }}
            >
              Details
            </Button>
            {messages.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  void offlineVoiceService.stopSpeaking();
                  setSpeakingMessageId(null);
                  setTtsNotice(null);
                  clearHistory();
                }}
                leftIcon={<Trash2 size={13} />}
                style={{
                  minHeight: 30,
                  padding: '3px 9px',
                  fontSize: 12,
                  borderRadius: 'var(--radius-pill)',
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {(showBannerDetails || isAlertBanner) && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            <div>{statusDetails}</div>
            <div style={{ marginTop: 3, color: 'var(--text-muted)' }}>
              Clinician-assisting protocol reference only — always escalate danger signs to ANM / MO / 108.
            </div>
          </div>
        )}
      </Card>

      {/* Responsive Chat Container — Fills remaining viewport cleanly */}
      <Card
        padding={isKeyboardOpen ? '8px 10px' : 12}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          overflow: 'hidden',
          borderColor: 'var(--ai-border)',
        }}
      >
        <div className="ss-chat-scroll">
          {messages.length === 0 ? (
            <div style={{ margin: 'auto 0' }}>
              <EmptyState
                icon={<BotMessageSquare size={24} />}
                title="Protocol & Field Guidance Assistant"
                description={
                  isPreviewMode
                    ? 'Ask a sample question or trigger a UI preview layout below. Real clinical answers require connecting POST /v1/ask.'
                    : 'Ask a frontline protocol question in English, Hinglish, Hindi, or Telugu. Answers cite the official protocol sections.'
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
                ttsSupported={ttsSupported}
                isSpeaking={speakingMessageId === msg.id}
                onToggleSpeak={(item) => void handleToggleSpeak(item)}
              />
            ))
          )}

          {sending && (
            <div style={{ maxWidth: 320 }}>
              <LoadingSkeleton rows={1} height={56} />
            </div>
          )}

          {ttsNotice && (
            <ErrorState
              title="Voice playback notice"
              message={ttsNotice}
            />
          )}

          {error && (
            <ErrorState
              title="AI service request failed"
              message={error}
            />
          )}

          <div ref={bottomRef} />
        </div>

        {/* Fixed Bottom Composer + Offline Voice Input (Review before Send) */}
        <div className="ss-chat-composer-wrap">
          {!isKeyboardOpen && (
            <div
              className="ss-neu-inset"
              style={{
                padding: '6px 10px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--ai-surface)',
                borderColor: 'var(--ai-border)',
              }}
            >
              <Sparkles size={13} style={{ color: 'var(--ai-accent)', flexShrink: 0 }} />
              <span style={{ fontSize: 11.5, color: 'var(--ai-text)', fontWeight: 600 }}>
                Citations link to protocol sections
              </span>
            </div>
          )}
          <VoiceReviewPanel
            status={voice.status}
            livePartial={voice.livePartial}
            elapsedSeconds={voice.elapsedSeconds}
            draftTranscript={voice.draftTranscript}
            errorMsg={voice.errorMsg}
            diag={voice.lastDiag}
            onChangeDraft={voice.setDraftTranscript}
            onConfirmInsert={voice.handleConfirmInsert}
            onRetry={() => void voice.handleStart()}
            onDiscard={voice.handleDiscard}
          />
          <form
            onSubmit={handleSend}
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'flex-end',
            }}
          >
            <textarea
              ref={composerRef}
              rows={1}
              className="ss-input ss-chat-composer-input"
              placeholder={
                isPreviewMode
                  ? 'Type a question to preview chat UI...'
                  : 'Ask a protocol question...'
              }
              aria-label="Ask MedShield AI Assistant"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              onFocus={() => {
                window.setTimeout(() => {
                  bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
                }, 120);
              }}
              disabled={sending}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                maxHeight: 96,
                padding: '10px 12px',
                lineHeight: 1.38,
                resize: 'none',
                overflowY: 'auto',
              }}
            />
            <VoiceTriggerButton
              compact
              status={voice.status}
              disabled={voice.disabled}
              label="Speak question"
              onStart={() => {
                setSpeakingMessageId(null);
                void voice.handleStart();
              }}
              onStop={() => void voice.handleStop()}
            />
            <Button
              type="submit"
              disabled={!input.trim() || sending}
              loading={sending}
              leftIcon={<Send size={16} />}
              style={{ minHeight: 44, paddingInline: 14, flexShrink: 0 }}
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
