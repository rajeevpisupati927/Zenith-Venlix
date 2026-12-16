import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getDeviceLocalDateIso,
  getOperationalDateIso,
  msUntilNextLocalMidnight,
  setDevOperationalDateOverride,
  subscribeOperationalDate,
} from '../operationalDate';

describe('Operational Local Date Utilities', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses local calendar year/month/day rather than UTC toISOString across timezone boundaries', () => {
    // Simulate UTC+05:30 at 00:15 local on 2026-12-16 (UTC is still 2026-12-15T18:45Z)
    const istEarlyMorning = {
      getFullYear: () => 2026,
      getMonth: () => 11,
      getDate: () => 16,
      toISOString: () => '2026-12-15T18:45:00.000Z',
    } as unknown as Date;
    expect(getDeviceLocalDateIso(istEarlyMorning)).toBe('2026-12-16');

    // Simulate UTC-05:00 at 23:30 local on 2026-12-16 (UTC is already 2026-12-17T04:30Z)
    const estLateNight = {
      getFullYear: () => 2026,
      getMonth: () => 11,
      getDate: () => 16,
      toISOString: () => '2026-12-17T04:30:00.000Z',
    } as unknown as Date;
    expect(getDeviceLocalDateIso(estLateNight)).toBe('2026-12-16');

    // Real Date local construction matches local getters
    const realLocal = new Date(2026, 0, 5, 0, 5, 0);
    expect(getDeviceLocalDateIso(realLocal)).toBe('2026-01-05');
  });

  it('computes milliseconds until next local midnight including month/year rollovers', () => {
    const nye = new Date(2026, 11, 31, 23, 59, 30, 0);
    expect(msUntilNextLocalMidnight(nye)).toBe(31_000);
  });

  it('supports DEV-only evaluation override and notifies subscribers on date change', () => {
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

    const listener = vi.fn();
    const unsub = subscribeOperationalDate(listener);

    setDevOperationalDateOverride('2026-10-26');
    expect(getOperationalDateIso()).toBe('2026-10-26');
    expect(listener).toHaveBeenCalledTimes(1);

    setDevOperationalDateOverride(null);
    expect(getOperationalDateIso()).toBe(getDeviceLocalDateIso());
    expect(listener).toHaveBeenCalledTimes(2);

    unsub();
  });
});
