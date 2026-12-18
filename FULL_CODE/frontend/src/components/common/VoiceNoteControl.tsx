import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react';
import {
  VoiceDiagnostics,
  offlineVoiceService,
  voiceLocaleLabel,
} from '../../services/voice/offlineVoiceService';
import { Button } from './Button';

export interface UseOfflineVoiceOptions {
  currentValue: string;
  onInsertTranscript: (nextValue: string) => void;
  disabled?: boolean;
  initialLocale?: VoiceLanguageChoice;
  allowedLocales?: ReadonlyArray<VoiceLanguageChoice>;
}

export type VoiceUiStatus = 'idle' | 'preparing' | 'listening' | 'review';
export type VoiceLanguageChoice = 'en-IN' | 'hi-IN' | 'te-IN' | 'auto';

export const VOICE_LANGUAGE_STORAGE_KEY = 'medshield_voice_locale_v1';

export const VOICE_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: VoiceLanguageChoice;
  shortLabel: string;
  label: string;
}> = [
  { code: 'en-IN', shortLabel: 'EN', label: 'English' },
  { code: 'hi-IN', shortLabel: 'हिन्दी', label: 'Hindi' },
  { code: 'te-IN', shortLabel: 'తెలుగు', label: 'Telugu' },
  { code: 'auto', shortLabel: 'Auto', label: 'Auto' },
];

export function readStoredVoiceLocale(fallback: VoiceLanguageChoice = 'auto'): VoiceLanguageChoice {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(VOICE_LANGUAGE_STORAGE_KEY);
    if (raw === 'en-IN' || raw === 'hi-IN' || raw === 'te-IN' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage read failures in restricted environments.
  }
  return fallback;
}

export function writeStoredVoiceLocale(locale: VoiceLanguageChoice): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(VOICE_LANGUAGE_STORAGE_KEY, locale);
    }
  } catch {
    // Ignore storage write failures.
  }
}

export function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function useOfflineVoice({
  currentValue,
  onInsertTranscript,
  disabled = false,
  initialLocale,
  allowedLocales,
}: UseOfflineVoiceOptions) {
  const [locale, setLocaleState] = useState<VoiceLanguageChoice>(() => {
    const candidate = initialLocale ?? readStoredVoiceLocale('auto');
    if (allowedLocales && allowedLocales.length > 0 && !allowedLocales.includes(candidate)) {
      const next = allowedLocales.includes('auto') ? 'auto' : allowedLocales[0];
      writeStoredVoiceLocale(next);
      return next;
    }
    return candidate;
  });
  const [status, setStatus] = useState<VoiceUiStatus>('idle');
  const [draftTranscript, setDraftTranscript] = useState('');
  const [livePartial, setLivePartial] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastDiag, setLastDiag] = useState<VoiceDiagnostics | null>(null);

  const handlesRef = useRef<Array<{ remove: () => Promise<void> }>>([]);
  const livePartialRef = useRef('');
  const statusRef = useRef<VoiceUiStatus>('idle');
  const stopSettledRef = useRef(false);
  const localeRef = useRef<VoiceLanguageChoice>(locale);

  const setLocale = (next: VoiceLanguageChoice) => {
    localeRef.current = next;
    setLocaleState(next);
    setErrorMsg(null);
    writeStoredVoiceLocale(next);
    if (next === 'hi-IN' || next === 'te-IN') {
      void offlineVoiceService.preloadModel(next).catch(() => undefined);
    }
  };

  const setStatusSynced = (next: VoiceUiStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const cleanupListeners = () => {
    const handles = handlesRef.current;
    handlesRef.current = [];
    handles.forEach((h) => {
      void h.remove().catch(() => undefined);
    });
  };

  useEffect(() => {
    return () => {
      cleanupListeners();
      void offlineVoiceService.cancelListening();
    };
  }, []);

  useEffect(() => {
    if (status !== 'listening') {
      if (status === 'idle') setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const attachListeners = async () => {
    cleanupListeners();
    const promises = [
      offlineVoiceService.onPartial((txt) => {
        livePartialRef.current = txt;
        setLivePartial(txt);
      }),
      offlineVoiceService.onState((st) => {
        if (st === 'loading_model') setStatusSynced('preparing');
        else if (st === 'listening') setStatusSynced('listening');
        else if (st === 'stopped' && statusRef.current === 'listening' && !stopSettledRef.current) {
          const fallback = livePartialRef.current.trim();
          if (fallback) {
            stopSettledRef.current = true;
            setDraftTranscript(fallback);
            livePartialRef.current = '';
            setLivePartial('');
            setStatusSynced('review');
          } else {
            setStatusSynced('idle');
          }
        }
      }),
      offlineVoiceService.onResult((res) => {
        if (res.diag) {
          setLastDiag(res.diag);
        }
        if (stopSettledRef.current) return;
        const clean = res.transcript.trim();
        if (clean) {
          stopSettledRef.current = true;
          livePartialRef.current = clean;
          setDraftTranscript(clean);
          setLivePartial('');
          setStatusSynced('review');
        }
      }),
      offlineVoiceService.onError((err) => {
        stopSettledRef.current = true;
        setErrorMsg(err.message);
        setStatusSynced('idle');
      }),
    ].filter(Boolean);

    for (const p of promises) {
      if (p) {
        const h = await p;
        handlesRef.current.push(h);
      }
    }
  };

  const handleStart = async () => {
    if (disabled || statusRef.current === 'listening' || statusRef.current === 'preparing') return;
    stopSettledRef.current = false;
    setErrorMsg(null);
    setLastDiag(null);
    livePartialRef.current = '';
    setLivePartial('');
    setDraftTranscript('');
    setElapsedSeconds(0);

    await attachListeners();
    setStatusSynced('preparing');
    try {
      await offlineVoiceService.startListening(localeRef.current);
      if ((statusRef.current as VoiceUiStatus) === 'preparing') {
        setStatusSynced('listening');
      }
    } catch (err) {
      cleanupListeners();
      setStatusSynced('idle');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to start offline speech recognition. Use manual typing instead.',
      );
    }
  };

  const handleStop = async () => {
    if (statusRef.current === 'preparing') {
      await offlineVoiceService.cancelListening();
      cleanupListeners();
      setStatusSynced('idle');
      return;
    }
    try {
      const res = await offlineVoiceService.stopListening();
      cleanupListeners();
      if (res.diag) {
        setLastDiag(res.diag);
      }
      if (stopSettledRef.current) return;
      const text = (res.transcript || livePartialRef.current || livePartial).trim();
      if (!text) {
        setStatusSynced('idle');
        setErrorMsg('No speech detected offline in recording. You can retry or type manually.');
        return;
      }
      stopSettledRef.current = true;
      setDraftTranscript(text);
      livePartialRef.current = '';
      setLivePartial('');
      setStatusSynced('review');
    } catch (err) {
      cleanupListeners();
      setStatusSynced('idle');
      setErrorMsg(
        err instanceof Error ? err.message : 'Speech recognition stopped with an error.',
      );
    }
  };

  const handleConfirmInsert = () => {
    if (statusRef.current !== 'review') return;
    const clean = draftTranscript.trim();
    if (!clean) {
      setErrorMsg('Transcript is empty. Edit, retry, or discard.');
      return;
    }
    const base = currentValue.trim();
    onInsertTranscript(base ? `${base} ${clean}` : clean);
    setDraftTranscript('');
    livePartialRef.current = '';
    setLivePartial('');
    setErrorMsg(null);
    setLastDiag(null);
    setStatusSynced('idle');
  };

  const handleDiscard = () => {
    void offlineVoiceService.cancelListening();
    cleanupListeners();
    setDraftTranscript('');
    livePartialRef.current = '';
    setLivePartial('');
    setErrorMsg(null);
    setLastDiag(null);
    setElapsedSeconds(0);
    setStatusSynced('idle');
  };

  return {
    locale,
    setLocale,
    languageName: voiceLocaleLabel(locale),
    isBundled: () => true,
    status,
    draftTranscript,
    setDraftTranscript,
    livePartial,
    elapsedSeconds,
    errorMsg,
    lastDiag,
    disabled,
    handleStart,
    handleStop,
    handleConfirmInsert,
    handleDiscard,
  };
}

const VoiceCheckDetails: React.FC<{ diag: VoiceDiagnostics; transcript: string }> = ({
  diag,
  transcript,
}) => {
  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const activeLocale = diag.detectedLocale || diag.locale;
  return (
    <details
      className="ss-neu-inset"
      style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--text-muted)' }}
    >
      <summary style={{ cursor: 'pointer' }}>Voice check</summary>
      <div style={{ marginTop: 4, lineHeight: 1.45 }}>
        <div>
          Engine: {diag.engine || 'offline'} ({diag.offlineVerified ? 'offline verified' : 'fallback'}) · Language: {voiceLocaleLabel(activeLocale)}
        </div>
        {diag.installedOnDeviceLocales && diag.installedOnDeviceLocales.length > 0 && (
          <div>Installed offline packs: {diag.installedOnDeviceLocales.join(', ')}</div>
        )}
        <div>
          Live updates: {diag.partialCount} (longest {diag.partialMaxChars} chars) · Segments: {diag.resultCount}
        </div>
        {diag.fallbackReason && <div>Fallback: {diag.fallbackReason}</div>}
        <div>
          Final result:{' '}
          {diag.fallbackUsed || diag.msStopToFinal < 0
            ? 'used partial fallback'
            : `arrived ${diag.msStopToFinal} ms after end`}
        </div>
        <div>Transcript length: {diag.finalChars} chars · Words in box: {words}</div>
      </div>
    </details>
  );
};

interface VoiceTriggerButtonProps {
  status: VoiceUiStatus;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  languageName?: string;
  onStart: () => void;
  onStop: () => void;
}

export const VoiceTriggerButton: React.FC<VoiceTriggerButtonProps> = ({
  status,
  disabled = false,
  label = 'Voice Note',
  compact = false,
  languageName,
  onStart,
  onStop,
}) => {
  const effectiveLabel = languageName ? `${label} (${languageName})` : label;
  if (status === 'listening' || status === 'preparing') {
    return (
      <Button
        type="button"
        size={compact ? 'md' : 'sm'}
        variant="primary"
        aria-label="Stop offline voice input"
        onClick={onStop}
        leftIcon={<Square size={14} />}
        style={compact ? { flexShrink: 0, minHeight: 44, paddingInline: 12 } : undefined}
      >
        Stop
      </Button>
    );
  }
  if (compact) {
    return (
      <button
        type="button"
        className="ss-btn ss-btn-secondary"
        disabled={disabled}
        aria-label={effectiveLabel}
        title={effectiveLabel}
        onClick={onStart}
        style={{
          flexShrink: 0,
          minWidth: 44,
          minHeight: 44,
          padding: 0,
          borderRadius: 'var(--radius-pill)',
        }}
      >
        <Mic size={18} />
      </button>
    );
  }
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      disabled={disabled}
      title={label}
      onClick={onStart}
      leftIcon={<Mic size={15} />}
    >
      {label}
    </Button>
  );
};

export interface VoiceLanguageSelectorProps {
  selectedLocale: VoiceLanguageChoice;
  onChange: (next: VoiceLanguageChoice) => void;
  disabled?: boolean;
  excludeLocales?: ReadonlyArray<VoiceLanguageChoice>;
}

export const VoiceLanguageSelector: React.FC<VoiceLanguageSelectorProps> = ({
  selectedLocale,
  onChange,
  disabled = false,
  excludeLocales,
}) => {
  const visibleOptions =
    excludeLocales && excludeLocales.length > 0
      ? VOICE_LANGUAGE_OPTIONS.filter((opt) => !excludeLocales.includes(opt.code))
      : VOICE_LANGUAGE_OPTIONS;
  return (
    <div
      role="group"
      aria-label="Voice input language"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        flexWrap: 'wrap',
        maxWidth: '100%',
      }}
    >
      {visibleOptions.map((opt) => {
        const active = selectedLocale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={active}
            aria-label={`Voice language: ${opt.label}`}
            disabled={disabled}
            onClick={() => onChange(opt.code)}
            style={{
              minHeight: 26,
              padding: '3px 9px',
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: active ? 700 : 600,
              lineHeight: 1.2,
              cursor: disabled ? 'not-allowed' : 'pointer',
              opacity: disabled && !active ? 0.65 : 1,
              border: active
                ? '1px solid var(--accent-primary, #4338ca)'
                : '1px solid var(--border-subtle, rgba(15, 23, 42, 0.14))',
              background: active
                ? 'var(--accent-primary, #312e81)'
                : 'var(--bg-surface, rgba(255, 255, 255, 0.72))',
              color: active ? '#ffffff' : 'var(--text-primary, #1e293b)',
              whiteSpace: 'nowrap',
              transition: 'background 120ms ease, color 120ms ease, border-color 120ms ease',
            }}
          >
            {opt.shortLabel}
          </button>
        );
      })}
    </div>
  );
};

interface VoiceReviewPanelProps {
  status: VoiceUiStatus;
  locale?: VoiceLanguageChoice;
  languageName?: string;
  isBundled?: (code: string) => boolean;
  onChangeLocale?: (next: VoiceLanguageChoice) => void;
  disabled?: boolean;
  livePartial: string;
  elapsedSeconds?: number;
  draftTranscript: string;
  errorMsg: string | null;
  diag?: VoiceDiagnostics | null;
  onChangeDraft: (next: string) => void;
  onConfirmInsert: () => void;
  onRetry: () => void;
  onDiscard: () => void;
  showStatusBadge?: boolean;
}

export const VoiceReviewPanel: React.FC<VoiceReviewPanelProps> = ({
  status,
  locale = 'auto',
  languageName,
  livePartial,
  elapsedSeconds = 0,
  draftTranscript,
  errorMsg,
  diag = null,
  onChangeDraft,
  onConfirmInsert,
  onRetry,
  onDiscard,
  showStatusBadge = true,
}) => {
  const activeLangText = languageName || voiceLocaleLabel(locale);
  return (
    <>
      {showStatusBadge && (status === 'preparing' || status === 'listening') && (
        <span
          role="status"
          className="ss-badge ss-badge-p1"
          style={{ fontSize: 11.5, alignSelf: 'flex-start' }}
        >
          {status === 'preparing'
            ? `Starting ${activeLangText} offline speech...`
            : `Listening (${activeLangText}) · ${formatElapsedTime(elapsedSeconds)}`}
        </span>
      )}

      {status === 'listening' && livePartial && (
        <div
          className="ss-neu-inset"
          style={{ padding: '6px 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}
        >
          {livePartial}
        </div>
      )}

      {status === 'review' && (
        <div
          className="ss-neu-inset"
          style={{
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Review / edit voice transcript before inserting (not auto-saved):
          </div>
          <textarea
            className="ss-input"
            rows={2}
            aria-label="Editable voice transcript"
            value={draftTranscript}
            onChange={(e) => onChangeDraft(e.target.value)}
            style={{ minHeight: 56, resize: 'vertical' }}
          />
          {diag && <VoiceCheckDetails diag={diag} transcript={draftTranscript} />}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button
              type="button"
              size="sm"
              onClick={onConfirmInsert}
              leftIcon={<Check size={13} />}
            >
              Confirm & Insert
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onRetry}
              leftIcon={<RotateCcw size={13} />}
            >
              Retry
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDiscard}
              leftIcon={<X size={13} />}
            >
              Discard
            </Button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="ss-neu-inset"
          style={{
            padding: '8px 10px',
            fontSize: 12.5,
            color: 'var(--status-error-text)',
            borderColor: 'var(--status-error-border)',
            background: 'var(--status-error-bg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div>{errorMsg}</div>
          {diag && <VoiceCheckDetails diag={diag} transcript="" />}
        </div>
      )}
    </>
  );
};

interface VoiceNoteControlProps {
  currentValue: string;
  onInsertTranscript: (nextValue: string) => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Automatic offline voice input control (on-device SpeechRecognizer with bundled Vosk fallback).
 * No manual language dropdown required.
 */
export const VoiceNoteControl: React.FC<VoiceNoteControlProps> = ({
  currentValue,
  onInsertTranscript,
  disabled = false,
  label = 'Voice Note',
}) => {
  const voice = useOfflineVoice({
    currentValue,
    onInsertTranscript,
    disabled,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <VoiceTriggerButton
          status={voice.status}
          disabled={voice.disabled}
          label={label}
          onStart={() => void voice.handleStart()}
          onStop={() => void voice.handleStop()}
        />

        <VoiceLanguageSelector
          selectedLocale={voice.locale}
          disabled={voice.disabled || voice.status === 'listening' || voice.status === 'preparing'}
          onChange={voice.setLocale}
        />

        {(voice.status === 'preparing' || voice.status === 'listening') && (
          <span role="status" className="ss-badge ss-badge-p1" style={{ fontSize: 11.5 }}>
            {voice.status === 'preparing'
              ? `Starting ${voiceLocaleLabel(voice.locale)} offline speech...`
              : `Listening (${voiceLocaleLabel(voice.locale)}) · ${formatElapsedTime(voice.elapsedSeconds)}`}
          </span>
        )}
      </div>

      <VoiceReviewPanel
        status={voice.status}
        locale={voice.locale}
        livePartial={voice.livePartial}
        elapsedSeconds={voice.elapsedSeconds}
        draftTranscript={voice.draftTranscript}
        errorMsg={voice.errorMsg}
        diag={voice.lastDiag}
        onChangeDraft={voice.setDraftTranscript}
        onConfirmInsert={voice.handleConfirmInsert}
        onRetry={() => void voice.handleStart()}
        onDiscard={voice.handleDiscard}
        showStatusBadge={false}
      />
    </div>
  );
};
