/**
 * Offline Voice Input Service (HC-05 Stretch Goal Part 1).
 * Bridges strictly to the native Android Vosk plugin (`OfflineVoice`) using
 * per-locale bundled Vosk acoustic/language models. Never calls cloud APIs.
 */

import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export type VoiceLocale = 'te-IN' | 'en-IN' | 'hi-IN';

export const VOICE_LOCALES: ReadonlyArray<{ code: VoiceLocale; label: string }> = [
  { code: 'te-IN', label: 'Telugu' },
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
];

export const DEFAULT_VOICE_LOCALE: VoiceLocale = 'te-IN';

export function voiceLocaleLabel(code: string): string {
  return VOICE_LOCALES.find((l) => l.code === code)?.label ?? code;
}

export type VoiceErrorCode =
  | 'permission_denied'
  | 'unsupported_locale'
  | 'model_missing'
  | 'device_unsupported'
  | 'empty_recording'
  | 'already_listening'
  | 'recognition_error';

export interface VoiceCapabilities {
  supported: boolean;
  hasMicrophone: boolean;
  modelBundled: boolean;
  modelPreloaded?: boolean;
  modelState?: 'idle' | 'loading' | 'ready' | 'error' | 'missing';
  modelError?: string;
  modelLoadMs?: number;
  permissionState: string;
  locale: string;
  availableLocales?: string[];
  engine: string;
  modelDir?: string;
  reason?: string;
}

export interface VoiceMetrics {
  micInitMs?: number;
  modelLoadMs?: number;
  firstPartialMs?: number;
  stopFlushMs?: number;
  framesRead?: number;
}

export interface VoiceDiagnostics {
  partialCount: number;
  partialMaxChars: number;
  resultCount: number;
  finalChars: number;
  msStopToFinal: number;
  fallbackUsed: boolean;
  locale: string;
  modelDir: string;
}

export interface VoiceStopResult {
  transcript: string;
  isFinal: boolean;
  isEmpty: boolean;
  locale: string;
  metrics?: VoiceMetrics;
  diag?: VoiceDiagnostics;
}

export interface WordErrorRateResult {
  wer: number;
  substitutions: number;
  deletions: number;
  insertions: number;
  referenceWords: number;
}

/**
 * Computes word-level edit distance (Levenshtein WER) against a reference transcript
 * for repeatable offline speech recognition evaluation without post-processing rewrites.
 */
export function computeWordErrorRate(reference: string, hypothesis: string): WordErrorRateResult {
  const tokenize = (text: string) =>
    text
      .trim()
      .toLowerCase()
      .replace(/[.,!?;:'"()[\]{}]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const ref = tokenize(reference);
  const hyp = tokenize(hypothesis);
  const n = ref.length;
  const m = hyp.length;

  if (n === 0) {
    return {
      wer: m === 0 ? 0 : 1,
      substitutions: 0,
      deletions: 0,
      insertions: m,
      referenceWords: 0,
    };
  }

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const op: Array<Array<'match' | 'sub' | 'del' | 'ins'>> = Array.from({ length: n + 1 }, () =>
    new Array<'match' | 'sub' | 'del' | 'ins'>(m + 1).fill('match'),
  );

  for (let i = 1; i <= n; i++) {
    dp[i][0] = i;
    op[i][0] = 'del';
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = j;
    op[0][j] = 'ins';
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const subCost = dp[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1);
      const delCost = dp[i - 1][j] + 1;
      const insCost = dp[i][j - 1] + 1;

      if (subCost <= delCost && subCost <= insCost) {
        dp[i][j] = subCost;
        op[i][j] = ref[i - 1] === hyp[j - 1] ? 'match' : 'sub';
      } else if (delCost <= insCost) {
        dp[i][j] = delCost;
        op[i][j] = 'del';
      } else {
        dp[i][j] = insCost;
        op[i][j] = 'ins';
      }
    }
  }

  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const move = op[i][j];
    if (move === 'match') {
      i--;
      j--;
    } else if (move === 'sub') {
      substitutions++;
      i--;
      j--;
    } else if (move === 'del') {
      deletions++;
      i--;
    } else {
      insertions++;
      j--;
    }
  }

  return {
    wer: Number((dp[n][m] / n).toFixed(4)),
    substitutions,
    deletions,
    insertions,
    referenceWords: n,
  };
}

interface OfflineVoicePluginContract {
  getCapabilities(options?: { locale?: string }): Promise<VoiceCapabilities>;
  preloadModel(options?: { locale?: string }): Promise<{ ready: boolean; locale?: string; modelLoadMs?: number }>;
  startListening(options?: { locale?: string }): Promise<{
    started: boolean;
    locale: string;
    micInitMs?: number;
    modelLoadMs?: number;
  }>;
  stopListening(): Promise<VoiceStopResult>;
  cancelListening(): Promise<{ cancelled: boolean }>;
  addListener(
    eventName: 'voicePartial',
    listenerFunc: (event: { text: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'voiceResult',
    listenerFunc: (event: VoiceStopResult) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'voiceState',
    listenerFunc: (event: { state: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'voiceError',
    listenerFunc: (event: { code: VoiceErrorCode; message: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const OfflineVoice = registerPlugin<OfflineVoicePluginContract>('OfflineVoice');

export class OfflineVoiceError extends Error {
  readonly code: VoiceErrorCode;

  constructor(code: VoiceErrorCode, message: string) {
    super(message);
    this.name = 'OfflineVoiceError';
    this.code = code;
  }
}

export function normalizePluginError(err: unknown): OfflineVoiceError {
  if (err instanceof OfflineVoiceError) return err;
  const anyErr = err as { code?: string; message?: string } | undefined;
  const rawCode = String(anyErr?.code || '');
  const msg = String(anyErr?.message || 'Offline voice recognition error.');
  const known: VoiceErrorCode[] = [
    'permission_denied',
    'unsupported_locale',
    'model_missing',
    'device_unsupported',
    'empty_recording',
    'already_listening',
    'recognition_error',
  ];
  const code = known.includes(rawCode as VoiceErrorCode)
    ? (rawCode as VoiceErrorCode)
    : /permission/i.test(msg)
      ? 'permission_denied'
      : /model/i.test(msg)
        ? 'model_missing'
        : /microphone|unsupported/i.test(msg)
          ? 'device_unsupported'
          : 'recognition_error';
  return new OfflineVoiceError(code, msg);
}

export const offlineVoiceService = {
  isNativeSupported(): boolean {
    try {
      return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('OfflineVoice');
    } catch {
      return false;
    }
  },

  async getCapabilities(locale: VoiceLocale = DEFAULT_VOICE_LOCALE): Promise<VoiceCapabilities> {
    if (!this.isNativeSupported()) {
      return {
        supported: false,
        hasMicrophone: false,
        modelBundled: false,
        modelPreloaded: false,
        modelState: 'missing',
        permissionState: 'unavailable',
        locale,
        availableLocales: [],
        engine: 'vosk-offline-android-only',
        reason:
          'Offline speech recognition runs on Android with the bundled Vosk models. Please type notes manually here.',
      };
    }
    return OfflineVoice.getCapabilities({ locale });
  },

  async preloadModel(locale: VoiceLocale = DEFAULT_VOICE_LOCALE): Promise<{ ready: boolean; modelLoadMs?: number }> {
    if (!this.isNativeSupported()) {
      return { ready: false };
    }
    try {
      return await OfflineVoice.preloadModel({ locale });
    } catch (err) {
      throw normalizePluginError(err);
    }
  },

  async startListening(locale: VoiceLocale = DEFAULT_VOICE_LOCALE): Promise<{ started: boolean; locale: string }> {
    if (!this.isNativeSupported()) {
      throw new OfflineVoiceError(
        'device_unsupported',
        'Offline speech recognition is available only on the Android app. Please enter notes manually.',
      );
    }
    try {
      return await OfflineVoice.startListening({ locale });
    } catch (err) {
      throw normalizePluginError(err);
    }
  },

  async stopListening(): Promise<VoiceStopResult> {
    if (!this.isNativeSupported()) {
      return { transcript: '', isFinal: true, isEmpty: true, locale: DEFAULT_VOICE_LOCALE };
    }
    try {
      return await OfflineVoice.stopListening();
    } catch (err) {
      throw normalizePluginError(err);
    }
  },

  async cancelListening(): Promise<void> {
    if (!this.isNativeSupported()) return;
    try {
      await OfflineVoice.cancelListening();
    } catch {
      // Ignore cancel cleanup errors
    }
  },

  onPartial(cb: (text: string) => void): Promise<PluginListenerHandle> | null {
    if (!this.isNativeSupported()) return null;
    return OfflineVoice.addListener('voicePartial', (e) => cb(e.text || ''));
  },

  onResult(cb: (res: VoiceStopResult) => void): Promise<PluginListenerHandle> | null {
    if (!this.isNativeSupported()) return null;
    return OfflineVoice.addListener('voiceResult', cb);
  },

  onState(cb: (state: string) => void): Promise<PluginListenerHandle> | null {
    if (!this.isNativeSupported()) return null;
    return OfflineVoice.addListener('voiceState', (e) => cb(e.state));
  },

  onError(cb: (err: OfflineVoiceError) => void): Promise<PluginListenerHandle> | null {
    if (!this.isNativeSupported()) return null;
    return OfflineVoice.addListener('voiceError', (e) =>
      cb(new OfflineVoiceError(e.code || 'recognition_error', e.message || 'Voice error.')),
    );
  },
};
