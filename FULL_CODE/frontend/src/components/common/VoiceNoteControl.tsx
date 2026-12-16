import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react';
import { offlineVoiceService } from '../../services/voice/offlineVoiceService';
import { Button } from './Button';

export interface UseOfflineVoiceOptions {
  currentValue: string;
  onInsertTranscript: (nextValue: string) => void;
  disabled?: boolean;
}

export type VoiceUiStatus = 'idle' | 'preparing' | 'listening' | 'review';

export function useOfflineVoice({
  currentValue,
  onInsertTranscript,
  disabled = false,
}: UseOfflineVoiceOptions) {
  const [status, setStatus] = useState<VoiceUiStatus>('idle');
  const [draftTranscript, setDraftTranscript] = useState('');
  const [livePartial, setLivePartial] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const handlesRef = useRef<Array<{ remove: () => Promise<void> }>>([]);
  const livePartialRef = useRef('');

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

  const attachListeners = async () => {
    cleanupListeners();
    const promises = [
      offlineVoiceService.onPartial((txt) => {
        livePartialRef.current = txt;
        setLivePartial(txt);
      }),
      offlineVoiceService.onState((st) => {
        if (st === 'loading_model') setStatus('preparing');
        else if (st === 'listening') setStatus('listening');
      }),
      offlineVoiceService.onResult((res) => {
        const clean = res.transcript.trim();
        if (clean) {
          livePartialRef.current = clean;
          setDraftTranscript(clean);
          setStatus('review');
        }
      }),
      offlineVoiceService.onError((err) => {
        setErrorMsg(err.message);
        setStatus('idle');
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
    if (disabled || status === 'listening' || status === 'preparing') return;
    setErrorMsg(null);
    livePartialRef.current = '';
    setLivePartial('');
    setDraftTranscript('');

    await attachListeners();
    setStatus('preparing');
    try {
      await offlineVoiceService.startListening();
      setStatus('listening');
    } catch (err) {
      cleanupListeners();
      setStatus('idle');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to start offline Telugu speech recognition. Use manual typing instead.',
      );
    }
  };

  const handleStop = async () => {
    try {
      const res = await offlineVoiceService.stopListening();
      cleanupListeners();
      const text = (res.transcript || livePartialRef.current || livePartial).trim();
      if (!text) {
        setStatus('idle');
        setErrorMsg('No Telugu speech detected in recording. You can retry or type manually.');
        return;
      }
      setDraftTranscript(text);
      livePartialRef.current = '';
      setLivePartial('');
      setStatus('review');
    } catch (err) {
      cleanupListeners();
      setStatus('idle');
      setErrorMsg(
        err instanceof Error ? err.message : 'Speech recognition stopped with an error.',
      );
    }
  };

  const handleConfirmInsert = () => {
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
    setStatus('idle');
  };

  const handleDiscard = () => {
    void offlineVoiceService.cancelListening();
    cleanupListeners();
    setDraftTranscript('');
    livePartialRef.current = '';
    setLivePartial('');
    setErrorMsg(null);
    setStatus('idle');
  };

  return {
    status,
    draftTranscript,
    setDraftTranscript,
    livePartial,
    errorMsg,
    disabled,
    handleStart,
    handleStop,
    handleConfirmInsert,
    handleDiscard,
  };
}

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
  label = 'Telugu Voice',
  compact = false,
  onStart,
  onStop,
}) => {
  if (status === 'listening' || status === 'preparing') {
    return (
      <Button
        type="button"
        size="sm"
        variant="primary"
        aria-label="Stop offline Telugu voice input"
        onClick={onStop}
        leftIcon={<Square size={13} />}
        style={compact ? { flexShrink: 0 } : undefined}
      >
        Stop
      </Button>
    );
  }
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      disabled={disabled}
      aria-label={compact ? label : undefined}
      title={label}
      onClick={onStart}
      leftIcon={<Mic size={15} />}
      style={compact ? { flexShrink: 0, paddingInline: 10 } : undefined}
    >
      {compact ? null : label}
    </Button>
  );
};

interface VoiceReviewPanelProps {
  status: VoiceUiStatus;
  livePartial: string;
  draftTranscript: string;
  errorMsg: string | null;
  onChangeDraft: (next: string) => void;
  onConfirmInsert: () => void;
  onRetry: () => void;
  onDiscard: () => void;
  showStatusBadge?: boolean;
}

export const VoiceReviewPanel: React.FC<VoiceReviewPanelProps> = ({
  status,
  livePartial,
  draftTranscript,
  errorMsg,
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
            ? 'Loading offline Telugu model...'
            : 'Listening (Telugu offline)...'}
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
            Review / edit Telugu transcript before inserting (not auto-saved):
          </div>
          <textarea
            className="ss-input"
            rows={2}
            aria-label="Editable Telugu voice transcript"
            value={draftTranscript}
            onChange={(e) => onChangeDraft(e.target.value)}
            style={{ minHeight: 56, resize: 'vertical' }}
          />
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
        <div role="alert" style={{ fontSize: 12, color: 'var(--priority-1-text)' }}>
          {errorMsg}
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
 * Minimal offline Telugu voice input control:
 * - Compact mic trigger beside an existing input
 * - Explicit recording indicator while active
 * - Editable transcript review box before explicit Confirm & Insert (never auto-submits)
 */
export const VoiceNoteControl: React.FC<VoiceNoteControlProps> = ({
  currentValue,
  onInsertTranscript,
  disabled = false,
  label = 'Telugu Voice',
}) => {
  const voice = useOfflineVoice({ currentValue, onInsertTranscript, disabled });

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
              ? 'Loading offline Telugu model...'
              : 'Listening (Telugu offline)...'}
          </span>
        )}
      </div>

      <VoiceReviewPanel
        status={voice.status}
        livePartial={voice.livePartial}
        draftTranscript={voice.draftTranscript}
        errorMsg={voice.errorMsg}
        onChangeDraft={voice.setDraftTranscript}
        onConfirmInsert={voice.handleConfirmInsert}
        onRetry={() => void voice.handleStart()}
        onDiscard={voice.handleDiscard}
        showStatusBadge={false}
      />
    </div>
  );
};
