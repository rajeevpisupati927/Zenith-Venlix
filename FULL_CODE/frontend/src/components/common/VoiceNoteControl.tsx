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
}

export type VoiceUiStatus = 'idle' | 'preparing' | 'listening' | 'review';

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
}: UseOfflineVoiceOptions) {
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
      await offlineVoiceService.startListening('auto');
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
  onStart: () => void;
  onStop: () => void;
}

export const VoiceTriggerButton: React.FC<VoiceTriggerButtonProps> = ({
  status,
  disabled = false,
  label = 'Voice Note',
  compact = false,
  onStart,
  onStop,
}) => {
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
        aria-label={label}
        title={label}
        onClick={onStart}
        style={{
          flexShrink: 0,
          minWidth: 44,
          minHeight: 44,
          padding: 0,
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

interface VoiceReviewPanelProps {
  status: VoiceUiStatus;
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
  return (
    <>
      {showStatusBadge && (status === 'preparing' || status === 'listening') && (
        <span
          role="status"
          className="ss-badge ss-badge-p1"
          style={{ fontSize: 11.5, alignSelf: 'flex-start' }}
        >
          {status === 'preparing'
            ? 'Starting offline speech engine...'
            : `Listening (Offline auto-detect) · ${formatElapsedTime(elapsedSeconds)}`}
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

        {(voice.status === 'preparing' || voice.status === 'listening') && (
          <span role="status" className="ss-badge ss-badge-p1" style={{ fontSize: 11.5 }}>
            {voice.status === 'preparing'
              ? 'Starting offline speech engine...'
              : `Listening (Offline auto-detect) · ${formatElapsedTime(voice.elapsedSeconds)}`}
          </span>
        )}
      </div>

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
        showStatusBadge={false}
      />
    </div>
  );
};
