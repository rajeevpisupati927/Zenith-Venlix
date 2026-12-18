export type SupportedUiLang = 'en' | 'te' | 'hi';

export const EN_STRINGS = {
  // Navigation tabs
  'nav.today': 'Today',
  'nav.households': 'Households',
  'nav.askAi': 'Ask AI',
  'nav.alerts': 'Alerts',
  'nav.more': 'More',
  'nav.allVisits': 'All visits',
  'nav.mapAndRoutes': 'Map and routes',
  'nav.profile': 'Profile',

  // Sync status
  'sync.synced': 'Synced',
  'sync.syncing': 'Syncing',
  'sync.pending': '{count} waiting to sync',
  'sync.needsReview': 'Needs review',
  'sync.local': 'Saved on this phone',

  // More page
  'more.title': 'More',
  'more.allVisitsTitle': 'All visits',
  'more.allVisitsSubtitle': 'View your full pending and done visit queue',
  'more.mapTitle': 'Map and routes',
  'more.mapSubtitle': 'Plan visits across your assigned villages',
  'more.syncTitle': 'Sync and review',
  'more.syncSubtitle': 'Check local changes and resolve conflicts',
  'more.profileTitle': 'Profile',
  'more.profileSubtitle': 'ASHA ID, assigned villages, and sign out',
  'more.appearanceTitle': 'Appearance',
  'more.appearanceSubtitle': 'Choose light, dark, or phone theme',

  // Common UI
  'common.close': 'Close',
  'common.technicalDetails': 'Technical details',
} as const;

export type StringKey = keyof typeof EN_STRINGS;

const EMPTY_TRANSLATIONS: Record<StringKey, string> = {
  'nav.today': '',
  'nav.households': '',
  'nav.askAi': '',
  'nav.alerts': '',
  'nav.more': '',
  'nav.allVisits': '',
  'nav.mapAndRoutes': '',
  'nav.profile': '',
  'sync.synced': '',
  'sync.syncing': '',
  'sync.pending': '',
  'sync.needsReview': '',
  'sync.local': '',
  'more.title': '',
  'more.allVisitsTitle': '',
  'more.allVisitsSubtitle': '',
  'more.mapTitle': '',
  'more.mapSubtitle': '',
  'more.syncTitle': '',
  'more.syncSubtitle': '',
  'more.profileTitle': '',
  'more.profileSubtitle': '',
  'more.appearanceTitle': '',
  'more.appearanceSubtitle': '',
  'common.close': '',
  'common.technicalDetails': '',
};

/**
 * English dictionary plus empty Telugu/Hindi shells.
 * Empty values fall back to English until native speakers fill them in.
 */
export const STRINGS: Record<SupportedUiLang, Record<StringKey, string>> = {
  en: EN_STRINGS,
  te: { ...EMPTY_TRANSLATIONS },
  hi: { ...EMPTY_TRANSLATIONS },
};

let activeUiLang: SupportedUiLang = 'en';

export function setUiLanguage(lang: SupportedUiLang): void {
  activeUiLang = lang;
}

export function getUiLanguage(): SupportedUiLang {
  return activeUiLang;
}

export function t(
  key: StringKey,
  vars?: Record<string, string | number>,
  lang: SupportedUiLang = activeUiLang,
): string {
  const localized = STRINGS[lang]?.[key];
  let template: string = localized && localized.trim().length > 0 ? localized : EN_STRINGS[key];

  if (vars) {
    for (const [varName, value] of Object.entries(vars)) {
      template = template.replace(new RegExp(`\\{${varName}\\}`, 'g'), String(value));
    }
  }
  return template;
}
