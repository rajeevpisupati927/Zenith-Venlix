/**
 * Offline Voice Input & TTS Service (HC-05 Stretch Goal Part 1).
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
  if (!code || code === 'auto') return 'Auto (Offline)';
  const exact = VOICE_LOCALES.find((l) => l.code === code)?.label;
  if (exact) return exact;
  const lower = code.trim().toLowerCase();
  if (lower.startsWith('en-') || lower === 'en') return 'English';
  if (lower.startsWith('hi-') || lower === 'hi') return 'Hindi';
  if (lower.startsWith('te-') || lower === 'te') return 'Telugu';
  return code;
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
  preferredEngine?: string;
  onDeviceAvailable?: boolean;
  offlineVerified?: boolean;
  installedOnDeviceLocales?: string[];
  installedMedshieldLocales?: string[];
  supportedOnDeviceLocales?: string[];
  bundledVoskLocales?: string[];
  probeNote?: string;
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
  detectedLocale?: string;
  engine?: string;
  offlineVerified?: boolean;
  installedOnDeviceLocales?: string[];
  fallbackReason?: string;
  modelDir: string;
}

export interface VoiceStopResult {
  transcript: string;
  isFinal: boolean;
  isEmpty: boolean;
  locale: string;
  engine?: string;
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
  preloadModel(options?: { locale?: string }): Promise<{
    ready: boolean;
    locale?: string;
    modelLoadMs?: number;
  }>;
  startListening(options?: { locale?: string }): Promise<{
    started: boolean;
    locale: string;
    micInitMs?: number;
    modelLoadMs?: number;
  }>;
  stopListening(): Promise<VoiceStopResult>;
  cancelListening(): Promise<{ cancelled: boolean }>;
  speak(options: { text: string; locale?: string }): Promise<{
    started: boolean;
    utteranceId: string;
    locale: string;
  }>;
  stopSpeaking(): Promise<{ stopped: boolean }>;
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
  addListener(
    eventName: 'ttsDone',
    listenerFunc: (event: { utteranceId: string }) => void,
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

  async getCapabilities(locale: string = 'auto'): Promise<VoiceCapabilities> {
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
        engine: 'offline-android-only',
        reason:
          'Offline speech recognition runs on Android with on-device speech packs or bundled Vosk. Please type notes manually here.',
      };
    }
    return OfflineVoice.getCapabilities({ locale });
  },

  async preloadModel(locale: string = 'auto'): Promise<{ ready: boolean; modelLoadMs?: number }> {
    if (!this.isNativeSupported()) {
      return { ready: false };
    }
    try {
      return await OfflineVoice.preloadModel({ locale });
    } catch (err) {
      throw normalizePluginError(err);
    }
  },

  async startListening(locale: string = 'auto'): Promise<{ started: boolean; locale: string }> {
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

  isTtsSupported(): boolean {
    if (this.isNativeSupported()) return true;
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  },

  async speak(text: string, locale?: string): Promise<{ locale: string; engine: 'android-tts' | 'web-speech' }> {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) {
      throw new OfflineVoiceError('recognition_error', 'Nothing to read aloud.');
    }

    if (this.isNativeSupported()) {
      try {
        const res = await OfflineVoice.speak({ text: clean, locale });
        return { locale: res.locale || locale || 'en-IN', engine: 'android-tts' };
      } catch (err) {
        throw normalizePluginError(err);
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      synth.cancel();
      const speechText = clean
        .replace(/\*\*|__|`/g, '')
        .replace(/>=/g, ' at least ')
        .replace(/<=/g, ' up to ')
        .replace(/°C/g, ' degrees Celsius')
        .replace(/°F/g, ' degrees Fahrenheit')
        .replace(/\/min/g, ' per minute');
      const utter = new SpeechSynthesisUtterance(speechText);
      const detectedLocale = /[\u0C00-\u0C7F]/.test(clean)
        ? 'te-IN'
        : /[\u0900-\u097F]/.test(clean)
          ? 'hi-IN'
          : locale || 'en-IN';
      utter.lang = detectedLocale;
      utter.rate = 0.92;
      utter.pitch = 1.0;
      synth.speak(utter);
      return { locale: detectedLocale, engine: 'web-speech' };
    }

    throw new OfflineVoiceError(
      'device_unsupported',
      'Offline voice playback is not supported in this browser.',
    );
  },

  async stopSpeaking(): Promise<void> {
    if (this.isNativeSupported()) {
      try {
        await OfflineVoice.stopSpeaking();
      } catch {
        // Ignore stop errors
      }
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser TTS cancel errors
      }
    }
  },

  onTtsDone(cb: (utteranceId: string) => void): Promise<PluginListenerHandle> | null {
    if (!this.isNativeSupported()) return null;
    return OfflineVoice.addListener('ttsDone', (e) => cb(e.utteranceId || ''));
  },
};
