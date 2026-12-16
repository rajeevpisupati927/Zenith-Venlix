import { DataSourceMode } from '../../types/domain';

const MODE_STORAGE_KEY = 'swasthya_saathi_data_source_mode';

export const API_CONFIG = {
  dataBaseUrl:
    (import.meta.env.VITE_DATA_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8001',
  aiBaseUrl:
    (import.meta.env.VITE_AI_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8000',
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
    return 'live_api';
  }
  const envMode = import.meta.env.VITE_DATA_SOURCE_MODE as string | undefined;
  if (envMode === 'live_api' || envMode === 'dev_mock') {
    return envMode;
  }
  try {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'live_api' || stored === 'dev_mock') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'live_api';
}

export function persistDataSourceMode(mode: DataSourceMode): DataSourceMode {
  const safeMode: DataSourceMode = API_CONFIG.isDevRuntime ? mode : 'live_api';
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, safeMode);
  } catch {
    // Ignore storage access errors
  }
  return safeMode;
}
