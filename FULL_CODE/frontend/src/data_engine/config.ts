/**
 * Shared configuration and deterministic UTC calendar-date utilities
 * matching FULL_CODE/config.py (TODAY = 2026-10-26).
 */

export const TODAY_ISO = '2026-10-26';
export const VIS_EVALUATION_DATE_ISO = TODAY_ISO;

const MS_PER_DAY = 86_400_000;
const ISO_DATE_STRICT_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Strictly validate YYYY-MM-DD (including leap years and month lengths)
 * and return epoch-day integer, or null if invalid.
 */
export function parseIsoEpochDay(raw: string): number | null {
  const m = ISO_DATE_STRICT_RE.exec(raw);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utcMs = Date.UTC(year, month - 1, day);
  const dt = new Date(utcMs);
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(utcMs / MS_PER_DAY);
}

export function epochDayToIso(epochDay: number): string {
  const dt = new Date(epochDay * MS_PER_DAY);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const epoch = parseIsoEpochDay(isoDate);
  if (epoch === null) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return epochDayToIso(epoch + days);
}

/**
 * Return (a - b) in whole calendar days using UTC calendar arithmetic.
 */
export function diffDaysIso(aIso: string, bIso: string): number {
  const a = parseIsoEpochDay(aIso);
  const b = parseIsoEpochDay(bIso);
  if (a === null || b === null) {
    throw new Error(`Invalid ISO date comparison: ${aIso} vs ${bIso}`);
  }
  return a - b;
}

export function minIsoDate(a: string, b: string): string {
  return a <= b ? a : b;
}

export function maxIsoDate(a: string, b: string): string {
  return a >= b ? a : b;
}
