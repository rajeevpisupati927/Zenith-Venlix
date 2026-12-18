import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  loadSavedMedicineLang,
  MEDICINE_LANG_OPTIONS,
  MEDICINE_LANG_STORAGE_KEY,
  MEDICINE_TOPICS,
  resolveLocalizedText,
  saveMedicineLang,
} from '../medicineReference';
import { ROLE_REGISTRY } from '../../roles/roleRegistry';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Navigation & daily-life Medicine Reference module', () => {
  const origWindow = globalThis.window;

  beforeEach(() => {
    const memStorage = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage: memStorage,
    };
  });

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      globalThis.window = origWindow;
    }
  });

  it('places Maps in bottom-nav slot 3 while keeping More at the end', () => {
    const nav = ROLE_REGISTRY.ASHA_WORKER.navItems;
    expect(nav).toHaveLength(5);
    expect(nav.map((item) => item.id)).toEqual([
      'overview',
      'households',
      'maps',
      'alerts',
      'more',
    ]);
    expect(nav[2].path).toBe('/asha/field-maps');
    expect(nav[2].iconKey).toBe('maps');
    expect(nav[4].id).toBe('more');
    expect(nav[4].path).toBe('/asha/more');
  });

  it('includes only daily-life diseases with medicine name, dosage, and per-day frequency', () => {
    expect(MEDICINE_TOPICS.map((t) => t.id)).toEqual([
      'fever',
      'cough',
      'cold',
      'diarrhoea',
      'headache',
      'acidity',
    ]);

    for (const topic of MEDICINE_TOPICS) {
      expect(topic.medicines.length).toBeGreaterThan(0);
      for (const med of topic.medicines) {
        expect(med.name.en.trim().length).toBeGreaterThan(0);
        expect(med.dosage.en.trim().length).toBeGreaterThan(0);
        expect(med.perDay.en.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('defaults Medicine language to English, persists Hinglish/Hindi, and falls back safely', () => {
    expect(MEDICINE_LANG_OPTIONS.map((o) => o.value)).toEqual(['en', 'hinglish', 'hi']);
    expect(loadSavedMedicineLang()).toBe('en');

    saveMedicineLang('hinglish');
    expect(window.localStorage.getItem(MEDICINE_LANG_STORAGE_KEY)).toBe('hinglish');
    expect(loadSavedMedicineLang()).toBe('hinglish');

    saveMedicineLang('hi');
    expect(loadSavedMedicineLang()).toBe('hi');

    expect(resolveLocalizedText({ en: 'ORS 1 packet in 1 litre' }, 'hi')).toBe(
      'ORS 1 packet in 1 litre',
    );
    expect(resolveLocalizedText({ en: 'Fallback', hinglish: '   ' }, 'hinglish')).toBe('Fallback');
  });
});
