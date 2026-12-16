import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react';
import { offlineVoiceService } from '../../services/voice/offlineVoiceService';
import { Button } from './Button';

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
  const [status, setStatus] = useState<'idle' | 'preparing' | 'listening' | 'review'>('idle');
  const [draftTranscript, setDraftTranscript] = useState('');
  const [livePartial, setLivePartial] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const handlesRef = useRef<Array<{ remove: () => Promise<void> }>>([]);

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
      offlineVoiceService.onPartial((txt) => setLivePartial(txt)),
      offlineVoiceService.onState((st) => {
        if (st === 'loading_model') setStatus('preparing');
        else if (st === 'listening') setStatus('listening');
      }),
      offlineVoiceService.onResult((res) => {
        if (res.transcript.trim()) {
          setDraftTranscript(res.transcript.trim());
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
      const text = (res.transcript || livePartial).trim();
      if (!text) {
        setStatus('idle');
        setErrorMsg('No Telugu speech detected in recording. You can retry or type manually.');
        return;
      }
      setDraftTranscript(text);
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
    setLivePartial('');
    setErrorMsg(null);
    setStatus('idle');
  };

  const handleDiscard = () => {
    void offlineVoiceService.cancelListening();
    cleanupListeners();
    setDraftTranscript('');
    setLivePartial('');
    setErrorMsg(null);
    setStatus('idle');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {status === 'listening' || status === 'preparing' ? (
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => void handleStop()}
            leftIcon={<Square size={13} />}
          >
            Stop
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled}
            onClick={() => void handleStart()}
            leftIcon={<Mic size={14} />}
          >
            {label}
          </Button>
        )}

        {(status === 'preparing' || status === 'listening') && (
          <span
            role="status"
            className="ss-badge ss-badge-p1"
            style={{ fontSize: 11.5 }}
          >
            {status === 'preparing'
              ? 'Loading offline Telugu model...'
              : 'Listening (Telugu offline)...'}
          </span>
        )}
      </div>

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
            onChange={(e) => setDraftTranscript(e.target.value)}
            style={{ minHeight: 56, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmInsert}
              leftIcon={<Check size={13} />}
            >
              Confirm & Insert
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleStart()}
              leftIcon={<RotateCcw size={13} />}
            >
              Retry
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleDiscard}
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
          }}
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
};
