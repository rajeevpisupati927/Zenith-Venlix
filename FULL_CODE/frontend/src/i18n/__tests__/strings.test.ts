import { describe, expect, it } from 'vitest';
import { EN_STRINGS, humanize, STRINGS, StringKey, t } from '../strings';

describe('i18n strings and humanize', () => {
  it('keeps te and hi shells complete and falls back to English when empty', () => {
    const enKeys = Object.keys(EN_STRINGS) as StringKey[];
    expect(Object.keys(STRINGS.te)).toEqual(enKeys);
    expect(Object.keys(STRINGS.hi)).toEqual(enKeys);

    expect(t('nav.today', undefined, 'te')).toBe('Overview');
    expect(t('sync.pending', { count: 4 }, 'hi')).toBe('4 waiting to sync');
  });

  it('maps technical codes and snake_case / UPPER_CASE values to plain sentence case', () => {
    expect(humanize('pending_sync')).toBe('Waiting to sync');
    expect(humanize('conflict')).toBe('Needs review');
    expect(humanize('ocr_completed')).toBe('Scanned');
    expect(humanize('partially_verified')).toBe('Partly checked');
    expect(humanize('FOLLOWUP_NOTE_ADDED')).toBe('Note added');
    expect(humanize('LOCATION_MISSING: 12')).toBe('12 houses need a location');
    expect(humanize('CRITICAL')).toBe('Urgent');
    expect(humanize('HIGH')).toBe('Soon');
    expect(humanize('OPEN')).toBe('New');
    expect(humanize('ACKNOWLEDGED')).toBe('Seen');
    expect(humanize('CUSTOM_FIELD_VALUE')).toBe('Custom field value');
  });
});
