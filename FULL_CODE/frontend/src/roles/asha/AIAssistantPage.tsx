import React, { useEffect, useRef, useState } from 'react';
import {
  BotMessageSquare,
  ChevronRight,
  Info,
  MoreHorizontal,
  PhoneCall,
  Send,
  ShieldBan,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAI } from '../../hooks/useAI';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import { getConfiguredHospitalPhone, HOSPITAL_PHONE_MISSING_LABEL } from '../../config/emergencyContacts';
import { aiService } from '../../services/ai/aiService';
import {
  CallPermissionStatus,
  getCallPermissionStatus,
  isEmergencyCallPluginAvailable,
  requestCallPermissionOnce,
} from '../../services/phone/emergencyCallService';
import { offlineVoiceService } from '../../services/voice/offlineVoiceService';
import { DEV_REFUSAL_EXAMPLES } from '../../mocks/development/alertsAndRefusalData';
import { ChatMessageItem, ProtocolSectionOut, RefusalCardData } from '../../types/domain';
import { t } from '../../i18n/strings';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FormattedProtocolText,
  ListRow,
  Skeleton,
  TechnicalDetails,
  VoiceLanguageSelector,
  VoiceReviewPanel,
  VoiceTriggerButton,
  useOfflineVoice,
} from '../../components/common';
import { RefusalCard } from '../../components/alerts/RefusalCard';
import { ChatMessage } from '../../components/dashboard/ChatMessage';

export const AIAssistantPage: React.FC = () => {
  const { messages, sending, error, health, isPreviewMode, sendMessage, clearHistory } = useAI();
  const isKeyboardOpen = useKeyboardOpen();
  const [input, setInput] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const [refusalsSheetOpen, setRefusalsSheetOpen] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [callPerm, setCallPerm] = useState<CallPermissionStatus | null>(null);
  const ttsSupported = offlineVoiceService.isTtsSupported();

  const voice = useOfflineVoice({
    currentValue: input,
    onInsertTranscript: (nextValue) => setInput(nextValue),
    disabled: sending,
    allowedLocales: ['en-IN', 'hi-IN', 'auto'],
  });

  useEffect(() => {
    const hPromise = offlineVoiceService.onTtsDone(() => setSpeakingMessageId(null));
    return () => {
      void hPromise?.then((h) => h.remove()).catch(() => undefined);
      void offlineVoiceService.stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!isEmergencyCallPluginAvailable()) return;
    let active = true;
    void getCallPermissionStatus().then((st) => {
      if (active) setCallPerm(st);
    });
    return () => {
      active = false;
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
  const [sectionSheet, setSectionSheet] = useState<{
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
      if (window.innerWidth > 920) {
        e.preventDefault();
        void handleSend();
      }
    }
  };

  const handleInspectSection = async (sectionId: string) => {
    setSectionSheet({ sectionId, loading: true, data: null, error: null });
    try {
      const sec = await aiService.getSection(sectionId);
      setSectionSheet({ sectionId, loading: false, data: sec, error: null });
    } catch (err) {
      setSectionSheet({
        sectionId,
        loading: false,
        data: null,
        error: err instanceof Error ? err.message : 'Unable to fetch protocol section.',
      });
    }
  };

  const isAlertBanner =
    health?.status === 'error' ||
    health?.status === 'model_missing' ||
    health?.status === 'pending_native_ai';

  const statusText = isPreviewMode
    ? 'UI preview'
    : health?.status === 'loading'
      ? 'Loading...'
      : isAlertBanner
        ? 'Unavailable'
        : t('ai.worksOffline');

  const statusDetails = isPreviewMode
    ? 'AI backend (/v1/ask) is not connected. UI preview mode shows layout without generating clinical advice.'
    : health?.status === 'pending_native_ai' || health?.service === 'swasthya-saathi-ai-native'
      ? String(health.note || `On-device status: ${health.status}`)
      : `Service status: ${health?.status || 'checking...'}`;

  const sampleQuestions = [
    t('ai.sampleQ1'),
    t('ai.sampleQ2'),
    t('ai.sampleQ3'),
    t('ai.sampleQ4'),
  ];

  const historyRefusals: RefusalCardData[] = messages
    .filter((m) => m.sender === 'assistant' && m.refused)
    .map((m) => ({
      id: m.id,
      reason_label: 'Out-of-scope redirect',
      message: m.text,
      redirect_to:
        typeof m.metadata?.redirect_target === 'string'
          ? m.metadata.redirect_target
          : 'Medical Officer / Supervising ANM',
      cited_section_ids: m.cited_section_ids,
      isDevelopmentFixture: m.isPreviewOnly,
    }));

  const refusalItems =
    historyRefusals.length > 0
      ? historyRefusals
      : isPreviewMode
        ? DEV_REFUSAL_EXAMPLES
        : [];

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
      {/* Compact Header Strip: "Ask MedShield" + green offline dot + "..." menu */}
      <Card
        padding={isKeyboardOpen ? '8px 12px' : '10px 14px'}
        style={{
          flexShrink: 0,
          borderColor: 'var(--ai-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <strong style={{ fontSize: 16, color: 'var(--text-heading)' }}>{t('ai.title')}</strong>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--text-secondary)',
            }}
          >
            <span
              aria-hidden="true"
              className="ss-status-dot"
              style={{
                background: isAlertBanner
                  ? 'var(--status-danger-fg)'
                  : isPreviewMode || health?.status === 'loading'
                    ? 'var(--status-warn-fg)'
                    : 'var(--status-success-fg)',
              }}
            />
            <span>{statusText}</span>
          </span>
        </div>

        <button
          type="button"
          className="ss-header-icon-btn"
          aria-label={t('ai.moreActions')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="ss-menu-popover" role="menu">
            <button
              type="button"
              role="menuitem"
              className="ss-menu-item"
              onClick={() => {
                setMenuOpen(false);
                setDetailsSheetOpen(true);
              }}
            >
              <Info size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('ai.details')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="ss-menu-item"
              onClick={() => {
                setMenuOpen(false);
                setRefusalsSheetOpen(true);
              }}
            >
              <ShieldBan size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {t('ai.refusalHistory')}
                {refusalItems.length > 0 ? ` (${refusalItems.length})` : ''}
              </span>
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                role="menuitem"
                className="ss-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  void offlineVoiceService.stopSpeaking();
                  setSpeakingMessageId(null);
                  setTtsNotice(null);
                  clearHistory();
                }}
              >
                <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{t('ai.clearChat')}</span>
              </button>
            )}
          </div>
        )}
      </Card>

      {isAlertBanner && (
        <Banner variant="warn" action={<Button size="sm" variant="secondary" onClick={() => setDetailsSheetOpen(true)}>{t('ai.details')}</Button>}>
          {statusDetails}
        </Banner>
      )}

      {!isKeyboardOpen &&
        callPerm &&
        !callPerm.canDirectCall &&
        (callPerm.status === 'prompt' || callPerm.status === 'prompt-with-rationale') && (
          <Banner
            variant="info"
            action={
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<PhoneCall size={14} strokeWidth={1.75} />}
                onClick={() => {
                  void requestCallPermissionOnce().then(setCallPerm);
                }}
              >
                Enable Direct Call
              </Button>
            }
          >
            Allow Phone permission once for one-tap emergency calling ({getConfiguredHospitalPhone() || HOSPITAL_PHONE_MISSING_LABEL}).
          </Banner>
        )}

      {ttsNotice && <Banner variant="warn">{ttsNotice}</Banner>}

      {/* Responsive Chat Container */}
      <Card
        padding={isKeyboardOpen ? '8px 10px' : 12}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          overflow: 'hidden',
        }}
      >
        <div className="ss-chat-scroll">
          {messages.length === 0 ? (
            <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <EmptyState
                icon={<BotMessageSquare size={20} strokeWidth={1.75} />}
                title={t('ai.sampleHeading')}
                description={
                  isPreviewMode
                    ? 'Tap a question or test an escalation or refusal preview below.'
                    : 'Answered strictly from official protocols with section citations. Prescriptions & out-of-scope questions redirect to a doctor.'
                }
              />

              <Card padding={0} className="ss-list-card">
                {sampleQuestions.map((question, idx) => (
                  <ListRow
                    key={question}
                    title={question}
                    showChevron
                    divider={idx < sampleQuestions.length - 1}
                    onClick={() => void sendMessage(question)}
                    leading={<ChevronRight size={18} strokeWidth={1.75} style={{ color: 'var(--ai-accent)' }} />}
                  />
                ))}
              </Card>

              {isPreviewMode && (
                <div className="ss-chips-row" style={{ justifyContent: 'center' }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Sparkles size={16} strokeWidth={1.75} />}
                    onClick={() => void sendMessage('[preview:escalation] Sample danger sign layout')}
                  >
                    Preview escalation card
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void sendMessage('[preview:refusal] Sample refusal card layout')}
                  >
                    Preview redirect card
                  </Button>
                </div>
              )}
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
              <Skeleton variant="row" count={1} height={48} />
            </div>
          )}

          {error && <ErrorState title="Unable to get answer" message={error} />}

          <div ref={bottomRef} />
        </div>

        {/* Fixed Rounded Composer Bar + Existing Voice Review/Picker */}
        <div className="ss-chat-composer-wrap">
          <VoiceReviewPanel
            status={voice.status}
            livePartial={voice.livePartial}
            elapsedSeconds={voice.elapsedSeconds}
            draftTranscript={voice.draftTranscript}
            errorMsg={voice.errorMsg}
            languageName={voice.languageName}
            diag={voice.lastDiag}
            locale={voice.locale}
            isBundled={voice.isBundled}
            onChangeLocale={voice.setLocale}
            disabled={sending}
            onChangeDraft={voice.setDraftTranscript}
            onConfirmInsert={voice.handleConfirmInsert}
            onRetry={() => void voice.handleStart()}
            onDiscard={voice.handleDiscard}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              flexWrap: 'wrap',
              paddingInline: 4,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
              Voice:
            </span>
            <VoiceLanguageSelector
              selectedLocale={voice.locale}
              disabled={voice.status === 'listening' || voice.status === 'preparing'}
              onChange={voice.setLocale}
              excludeLocales={['te-IN']}
            />
          </div>
          <form onSubmit={handleSend} className="ss-chat-composer-bar">
            <textarea
              ref={composerRef}
              rows={1}
              className="ss-chat-composer-field"
              placeholder={
                isPreviewMode
                  ? 'Preview message...'
                  : 'Ask a question...'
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
            />
            <VoiceTriggerButton
              compact
              status={voice.status}
              disabled={voice.disabled}
              label="Speak question"
              languageName={voice.languageName}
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
              aria-label="Send message"
              style={{
                minHeight: 40,
                minWidth: 44,
                paddingInline: 12,
                borderRadius: 'var(--radius-pill)',
                flexShrink: 0,
              }}
            >
              <Send size={18} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </form>
        </div>
      </Card>

      {/* Protocol Section Sheet */}
      <BottomSheet
        open={Boolean(sectionSheet)}
        onClose={() => setSectionSheet(null)}
        title={sectionSheet ? t('ai.protocolChip', { id: sectionSheet.sectionId }) : ''}
        subtitle={sectionSheet?.data?.title}
      >
        {sectionSheet?.loading && <Skeleton variant="row" count={2} height={54} />}
        {sectionSheet && !sectionSheet.loading && sectionSheet.error && (
          <ErrorState title="Unable to load protocol" message={sectionSheet.error} />
        )}
        {sectionSheet && !sectionSheet.loading && sectionSheet.data && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <FormattedProtocolText content={sectionSheet.data.content} />
            <TechnicalDetails>
              {sectionSheet.data.document && (
                <div>Source: {sectionSheet.data.document.replace(/_/g, ' ')}</div>
              )}
              <div>Section ID: <code>{sectionSheet.sectionId}</code></div>
            </TechnicalDetails>
          </div>
        )}
      </BottomSheet>

      {/* AI Engine & Connection Details Sheet */}
      <BottomSheet
        open={detailsSheetOpen}
        onClose={() => setDetailsSheetOpen(false)}
        title={t('ai.details')}
        subtitle={t('ai.title')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.5 }}>
            {statusDetails}
          </p>
          <TechnicalDetails defaultOpen>
            <div>Status: <code>{health?.status || 'unknown'}</code></div>
            {typeof health?.service === 'string' && health.service && (
              <div>Service: <code>{health.service}</code></div>
            )}
            <div>Mode: <code>{isPreviewMode ? 'preview' : 'offline_or_live'}</code></div>
          </TechnicalDetails>
        </div>
      </BottomSheet>

      {/* Out-of-Scope Redirect / Refusal History Sheet (moved from Alerts) */}
      <BottomSheet
        open={refusalsSheetOpen}
        onClose={() => setRefusalsSheetOpen(false)}
        title={t('ai.refusalHistory')}
        subtitle="Questions redirected to a supervisor or Medical Officer"
      >
        {refusalItems.length === 0 ? (
          <EmptyState
            icon={<ShieldBan size={20} strokeWidth={1.75} />}
            title="No redirected questions in this chat"
            description="Out-of-scope questions that need doctor or ANM review appear here."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {refusalItems.map((item) => (
              <RefusalCard key={item.id} data={item} />
            ))}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
