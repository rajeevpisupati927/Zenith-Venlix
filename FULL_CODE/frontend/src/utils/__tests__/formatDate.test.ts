import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatAgo, formatCalendarDate, formatDay, formatSince, formatTime } from '../formatDate';
import { setDevOperationalDateOverride } from '../operationalDate';

function stubLocalStorage(): void {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  });
}

afterEach(() => {
  setDevOperationalDateOverride(null);
  vi.unstubAllGlobals();
});

describe('formatDate utilities', () => {
  it('resolves Today, Tomorrow, Yesterday against the operational date instead of phone clock', () => {
    stubLocalStorage();
    setDevOperationalDateOverride('2026-10-26');

    expect(formatDay('2026-10-26')).toBe('Today');
    expect(formatDay('2026-10-27')).toBe('Tomorrow');
    expect(formatDay('2026-10-25')).toBe('Yesterday');
    expect(formatDay('2026-11-02')).toBe('Mon, 2 Nov');
  });

  it('allows explicit operational date parameter override', () => {
    expect(formatDay('2026-11-02', '2026-11-01')).toBe('Tomorrow');
    expect(formatDay('2026-10-19', '2026-10-26')).toBe('Mon, 19 Oct');
  });

  it('formats explicit HC-05 operational calendar dates clearly', () => {
    expect(formatCalendarDate('2026-10-26')).toBe('Mon, 26 Oct 2026');
  });

  it('formats time in 12-hour lowercase style', () => {
    const d = new Date(2026, 9, 26, 17, 45, 0);
    expect(formatTime(d)).toBe('5:45 pm');
  });

  it('formats since dates cleanly', () => {
    expect(formatSince('2026-10-19')).toBe('since 19 Oct');
  });

  it('formats relative elapsed time with Intl.RelativeTimeFormat', () => {
    const now = new Date(2026, 9, 26, 12, 0, 0);
    expect(formatAgo(new Date(2026, 9, 26, 11, 59, 45), now)).toBe('just now');
    expect(formatAgo(new Date(2026, 9, 26, 11, 55, 0), now)).toBe('5 min ago');
    expect(formatAgo(new Date(2026, 9, 26, 10, 0, 0), now)).toBe('2 hr ago');
    expect(formatAgo(new Date(2026, 9, 23, 12, 0, 0), now)).toBe('3 days ago');
  });
});
