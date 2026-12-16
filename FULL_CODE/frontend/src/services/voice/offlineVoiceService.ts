/**
 * Offline Telugu Voice Input Service (HC-05 Stretch Goal Part 1).
 * Bridges strictly to the native Android Vosk plugin (`OfflineVoice`) using
 * the bundled `vosk-model-small-te` acoustic/language model. Never calls cloud APIs.
 */

import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export type VoiceErrorCode =
  | 'permission_denied'
  | 'model_missing'
  | 'device_unsupported'
  | 'empty_recording'
  | 'already_listening'
  | 'recognition_error';

export interface VoiceCapabilities {
  supported: boolean;
  hasMicrophone: boolean;
  modelBundled: boolean;
  permissionState: string;
  locale: string;
  engine: string;
  reason?: string;
}

export interface VoiceStopResult {
  transcript: string;
  isFinal: boolean;
  isEmpty: boolean;
  locale: string;
}

interface OfflineVoicePluginContract {
  getCapabilities(): Promise<VoiceCapabilities>;
  startListening(options?: { locale?: string }): Promise<{ started: boolean; locale: string }>;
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
  const msg = String(anyErr?.message || 'Offline Telugu voice recognition error.');
  const known: VoiceErrorCode[] = [
    'permission_denied',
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

  async getCapabilities(): Promise<VoiceCapabilities> {
    if (!this.isNativeSupported()) {
      return {
        supported: false,
        hasMicrophone: false,
        modelBundled: false,
        permissionState: 'unavailable',
        locale: 'te-IN',
        engine: 'vosk-offline-android-only',
        reason:
          'Offline Telugu speech recognition runs on Android with the bundled Vosk model. Please type notes manually here.',
      };
    }
    return OfflineVoice.getCapabilities();
  },

  async startListening(): Promise<{ started: boolean; locale: string }> {
    if (!this.isNativeSupported()) {
      throw new OfflineVoiceError(
        'device_unsupported',
        'Offline Telugu speech recognition is available only on the Android app. Please enter notes manually.',
      );
    }
    try {
      return await OfflineVoice.startListening({ locale: 'te-IN' });
    } catch (err) {
      throw normalizePluginError(err);
    }
  },

  async stopListening(): Promise<VoiceStopResult> {
    if (!this.isNativeSupported()) {
      return { transcript: '', isFinal: true, isEmpty: true, locale: 'te-IN' };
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
