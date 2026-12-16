/**
 * Local operational date resolver for Swasthya Saathi.
 *
 * Production / offline app mode ALWAYS uses the Android device's local calendar date
 * (using getFullYear/getMonth/getDate, never UTC toISOString conversion).
 *
 * Testing/evaluator overrides (2026-10-26) are strictly isolated to DEV builds
 * and ignored in production builds (!import.meta.env.DEV).
 */

import { parseIsoEpochDay } from '../data_engine/config';

const DEV_EVAL_DATE_KEY = 'swasthya_saathi_dev_eval_date';
const listeners = new Set<() => void>();

/**
 * Extract YYYY-MM-DD in the device's local timezone (never shifts day due to UTC offset).
 */
export function getDeviceLocalDateIso(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDevOperationalDateOverride(): string | null {
  if (!import.meta.env.DEV) {
    return null;
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = (window.localStorage.getItem(DEV_EVAL_DATE_KEY) ?? '').trim();
      if (stored && parseIsoEpochDay(stored) !== null) {
        return stored;
      }
    }
  } catch {
    // Ignore storage errors
  }

  const envDate = (import.meta.env.VITE_DEV_REFERENCE_DATE as string | undefined)?.trim();
  if (envDate && parseIsoEpochDay(envDate) !== null) {
    return envDate;
  }

  return null;
}

export function isDevOperationalDateOverrideActive(): boolean {
  return getDevOperationalDateOverride() !== null;
}

export function getOperationalDateIso(now: Date = new Date()): string {
  return getDevOperationalDateOverride() ?? getDeviceLocalDateIso(now);
}

export function setDevOperationalDateOverride(dateIso: string | null): void {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return;
  }
  try {
    if (!dateIso) {
      window.localStorage.removeItem(DEV_EVAL_DATE_KEY);
    } else if (parseIsoEpochDay(dateIso.trim()) !== null) {
      window.localStorage.setItem(DEV_EVAL_DATE_KEY, dateIso.trim());
    }
  } catch {
    // Ignore storage errors
  }
  notifyOperationalDateListeners();
}

export function notifyOperationalDateListeners(): void {
  listeners.forEach((cb) => cb());
}

export function subscribeOperationalDate(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Compute milliseconds until the next local midnight (+1s buffer) for rollover detection.
 */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
  return Math.max(1000, next.getTime() - now.getTime());
}
