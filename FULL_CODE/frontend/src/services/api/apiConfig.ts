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

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    host === '10.0.3.2' ||
    host.endsWith('.local')
  ) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/**
 * Validates that a configured backend URL is safe to transmit authenticated health/sync data to:
 * - Rejects credentials in URLs and non-HTTP(S) schemes.
 * - Requires HTTPS for public hostnames; permits HTTP only for trusted local/mDNS/RFC-1918 hosts.
 */
export function validateTrustedBackendUrl(rawUrl: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = normalizeBaseUrl(rawUrl);
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: '', error: 'Invalid backend URL format.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, normalized: '', error: 'Backend URL must not include embedded credentials.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, normalized: '', error: 'Backend URL must use https:// or local http://.' };
  }
  if (parsed.protocol === 'http:' && !isPrivateOrLocalHostname(parsed.hostname)) {
    return {
      valid: false,
      normalized: '',
      error: 'Untrusted endpoint rejected: non-local backends must use HTTPS.',
    };
  }
  return { valid: true, normalized: parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')) };
}

export function setRuntimeApiUrls(urls: { dataBaseUrl?: string; aiBaseUrl?: string }): void {
  if (urls.dataBaseUrl !== undefined) {
    const check = validateTrustedBackendUrl(urls.dataBaseUrl);
    if (!check.valid) {
      throw new Error(check.error || 'Untrusted Data API URL.');
    }
    writeStoredUrl(DATA_URL_STORAGE_KEY, check.normalized);
  }
  if (urls.aiBaseUrl !== undefined) {
    const check = validateTrustedBackendUrl(urls.aiBaseUrl);
    if (!check.valid) {
      throw new Error(check.error || 'Untrusted AI API URL.');
    }
    writeStoredUrl(AI_URL_STORAGE_KEY, check.normalized);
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
