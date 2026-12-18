import { getOperationalDateIso } from './operationalDate';

const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseDateInput(input: string | Date): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  const trimmed = String(input ?? '').trim();
  if (!trimmed) return null;

  const dateOnly = ISO_DATE_ONLY_RE.exec(trimmed);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const parsed = new Date(year, month - 1, day);
    if (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function localDayUtcMs(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Format a calendar day relative to the app's operational date:
 * "Today" | "Tomorrow" | "Yesterday" | "Mon, 2 Nov"
 */
export function formatDay(
  input: string | Date,
  operationalDateIso: string = getOperationalDateIso(),
): string {
  const target = parseDateInput(input);
  if (!target) return String(input ?? '');

  const opDate = parseDateInput(operationalDateIso);
  if (opDate) {
    const diffDays = Math.round((localDayUtcMs(target) - localDayUtcMs(opDate)) / MS_PER_DAY);
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays === -1) return 'Yesterday';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).formatToParts(target);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  if (weekday && day && month) {
    return `${weekday}, ${day} ${month}`;
  }
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(target);
}

/**
 * Format clock time as "5:45 pm".
 */
export function formatTime(input: string | Date): string {
  const date = parseDateInput(input);
  if (!date) return String(input ?? '');

  return new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(date)
    .replace(/\b(AM|PM)\b/gi, (m) => m.toLowerCase());
}

/**
 * Format an overdue/start anchor date as "since 19 Oct".
 */
export function formatSince(input: string | Date): string {
  const date = parseDateInput(input);
  if (!date) return String(input ?? '');

  const formatted = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
  }).format(date);

  return `since ${formatted}`;
}

/**
 * Format an explicit calendar date for display alongside "Today", e.g. "Mon, 26 Oct 2026".
 */
export function formatCalendarDate(input: string | Date): string {
  const date = parseDateInput(input);
  if (!date) return String(input ?? '');

  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  if (weekday && day && month && year) {
    return `${weekday}, ${day} ${month} ${year}`;
  }
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Format elapsed relative time (e.g., "5 min ago", "2 hr ago", "3 days ago").
 */
export function formatAgo(input: string | Date, now: Date = new Date()): string {
  const date = parseDateInput(input);
  if (!date) return String(input ?? '');

  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 45) {
    return 'just now';
  }

  const rtf = new Intl.RelativeTimeFormat('en', {
    numeric: 'always',
    style: 'short',
  });

  if (absSeconds < 3600) {
    const mins = Math.round(diffSeconds / 60);
    return rtf.format(mins, 'minute').replace('min.', 'min');
  }

  if (absSeconds < 86_400) {
    const hours = Math.round(diffSeconds / 3600);
    return rtf.format(hours, 'hour').replace('hr.', 'hr');
  }

  const days = Math.round(diffSeconds / 86_400);
  return rtf.format(days, 'day');
}
