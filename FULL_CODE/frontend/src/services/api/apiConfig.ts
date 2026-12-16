import { Capacitor } from '@capacitor/core';
import { DataSourceMode } from '../../types/domain';

const MODE_STORAGE_KEY = 'swasthya_saathi_data_source_mode';
const DATA_URL_STORAGE_KEY = 'swasthya_saathi_data_api_base_url';
const AI_URL_STORAGE_KEY = 'swasthya_saathi_ai_api_base_url';

function normalizeBaseUrl(raw: string | undefined | null): string {
  return (raw ?? '').trim().replace(/\/+$/, '');
}

function readStoredUrl(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeBaseUrl(window.localStorage.getItem(key));
  } catch {
    return '';
  }
}

function writeStoredUrl(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  const clean = normalizeBaseUrl(value);
  try {
    if (!clean) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, clean);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function resolveWebDefaultUrl(port: number): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:${port}`;
    }
  }
  return `http://127.0.0.1:${port}`;
}

/**
 * Resolves the active Data API base URL:
 * 1. Runtime user-configured URL in localStorage (needed on physical phones for laptop LAN IP)
 * 2. Build-time VITE_DATA_API_BASE_URL
 * 3. On web browsers: current hostname (or 127.0.0.1) on port 8001.
 *    On native Android: empty string until configured (never assumes phone's localhost is the backend).
 */
export function getDataApiBaseUrl(): string {
  const stored = readStoredUrl(DATA_URL_STORAGE_KEY);
  if (stored) return stored;

  const envUrl = normalizeBaseUrl(import.meta.env.VITE_DATA_API_BASE_URL as string | undefined);
  if (envUrl) return envUrl;

  return isNativeAndroidApp() ? '' : resolveWebDefaultUrl(8001);
}

export function getAiApiBaseUrl(): string {
  const stored = readStoredUrl(AI_URL_STORAGE_KEY);
  if (stored) return stored;

  const envUrl = normalizeBaseUrl(import.meta.env.VITE_AI_API_BASE_URL as string | undefined);
  if (envUrl) return envUrl;

  return isNativeAndroidApp() ? '' : resolveWebDefaultUrl(8000);
}

export function setRuntimeApiUrls(urls: { dataBaseUrl?: string; aiBaseUrl?: string }): void {
  if (urls.dataBaseUrl !== undefined) {
    writeStoredUrl(DATA_URL_STORAGE_KEY, urls.dataBaseUrl);
  }
  if (urls.aiBaseUrl !== undefined) {
    writeStoredUrl(AI_URL_STORAGE_KEY, urls.aiBaseUrl);
  }
}

export const API_CONFIG = {
  get dataBaseUrl(): string {
    return getDataApiBaseUrl();
  },
  get aiBaseUrl(): string {
    return getAiApiBaseUrl();
  },
  requestTimeoutMs: 8000,
  isDevRuntime: import.meta.env.DEV,
} as const;

/**
 * In production builds, mock data and simulated auth are strictly disallowed.
 * Defaults to 'live_api' so the frontend integrates with the backend out of the box.
 * In development builds, 'dev_mock' can still be opted into via env or Profile settings.
 */
export function getInitialDataSourceMode(): DataSourceMode {
  if (!API_CONFIG.isDevRuntime) {
    return 'offline_sqlite';
  }
  const envMode = import.meta.env.VITE_DATA_SOURCE_MODE as string | undefined;
  if (envMode === 'offline_sqlite' || envMode === 'live_api' || envMode === 'dev_mock') {
    return envMode;
  }
  try {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'offline_sqlite' || stored === 'live_api' || stored === 'dev_mock') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'offline_sqlite';
}

export function persistDataSourceMode(mode: DataSourceMode): DataSourceMode {
  const safeMode: DataSourceMode = API_CONFIG.isDevRuntime ? mode : 'offline_sqlite';
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, safeMode);
  } catch {
    // Ignore storage access errors
  }
  return safeMode;
}
