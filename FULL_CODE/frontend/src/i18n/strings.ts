export type SupportedUiLang = 'en' | 'te' | 'hi';

export const EN_STRINGS = {
  // Navigation tabs
  'nav.today': 'Overview',
  'nav.households': 'Households',
  'nav.medicine': 'Medicine',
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
  'sync.waiting': 'Waiting to sync',

  // Status & Priority (plain language)
  'status.urgent': 'Urgent',
  'status.soon': 'Soon',
  'status.due': 'Due',
  'status.thisWeek': 'This week',
  'status.dueNow': 'Due now',
  'status.dueNowSince': 'Due now · {since}',
  'status.overdue': 'Overdue',
  'status.overdueSince': 'Overdue · {since}',
  'status.done': 'Done',
  'status.new': 'New',
  'status.seen': 'Seen',
  'status.referred': 'Referred',
  'status.noDate': 'No date recorded',
  'status.scanned': 'Scanned',
  'status.partlyChecked': 'Partly checked',
  'status.noteAdded': 'Note added',
  'status.housesNeedLocation': '{count} houses need a location',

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

  // Today & Visits
  'today.title': 'Overview',
  'today.openVisits': 'Open visit list',
  'today.askAi': 'Ask AI',
  'today.assignedHouseholds': 'Assigned households',
  'today.pendingVisits': 'Pending visits',
  'today.urgentVisits': 'Urgent visits',
  'today.doneVisits': 'Done visits',
  'today.topScheduledVisits': 'Top scheduled visits',
  'today.viewAll': 'View all',
  'today.alertsTitle': 'Alerts',
  'today.openAlerts': 'Open alerts',
  'today.scheduleBreakdown': 'Visit summary',
  'visits.title': 'Visit list',
  'visits.dueDate': 'Due date',
  'visits.markVisitDone': 'Mark visit done',
  'visits.savedLocally': 'Visit saved on this phone (waiting to sync) at {time}.',
  'visits.pendingCount': 'Pending ({count})',
  'visits.doneCount': 'Done ({count})',

  // AI Assistant
  'ai.title': 'Ask MedShield',
  'ai.worksOffline': 'Works offline',
  'ai.titleOffline': 'Ask MedShield · Works offline',
  'ai.titlePreview': 'Ask MedShield · UI preview',
  'ai.titlePending': 'Ask MedShield · Native assistant pending',
  'ai.titleLoading': 'Ask MedShield · Loading models...',
  'ai.titleError': 'Ask MedShield · Assistant unavailable',
  'ai.titleLive': 'Ask MedShield',
  'ai.badgeGuidance': 'Protocol guidance',
  'ai.badgePreview': 'UI preview',
  'ai.sampleHeading': 'Try asking',
  'ai.sampleQ1': 'When is the 3rd ANC checkup due?',
  'ai.sampleQ2': 'Pregnant woman has severe headache and blurred vision',
  'ai.sampleQ3': 'Newborn weight is 1.6 kg at birth',
  'ai.sampleQ4': 'Diabetes patient is sweating and blood sugar is below 70',
  'ai.escBannerInfo': 'If you see this danger sign now, refer immediately.',
  'ai.dangerTitle': 'Refer now',
  'ai.dangerTitle108': 'Refer now – call 108',
  'ai.call108': 'Call 108',
  'ai.protocolChip': 'Protocol {id}',
  'ai.refusalHistory': 'Out-of-scope redirects',
  'ai.moreActions': 'More options',
  'ai.clearChat': 'Clear',
  'ai.details': 'Details',

  // Alerts
  'alerts.title': 'Alerts',
  'alerts.headerSubtitle': 'Mothers and babies who need you soon',
  'alerts.needsAction': 'Needs action',
  'alerts.allFilter': 'All',
  'alerts.all': 'All statuses',
  'alerts.acknowledge': 'Mark seen',
  'alerts.markReferred': 'Mark referred',
  'alerts.clinicalReviewRequired': 'Clinician/ASHA review required',

  // Common UI
  'common.close': 'Close',
  'common.technicalDetails': 'Technical details',
  'common.viewDetails': 'View details',
  'common.hideDetails': 'Hide details',
  'common.openHousehold': 'Open household',
} as const;

export type StringKey = keyof typeof EN_STRINGS;

const EMPTY_TRANSLATIONS: Record<StringKey, string> = Object.fromEntries(
  (Object.keys(EN_STRINGS) as StringKey[]).map((k) => [k, '']),
) as Record<StringKey, string>;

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

const HUMANIZE_MAP: Record<string, string> = {
  overview: 'Today',
  pending_sync: 'Waiting to sync',
  synced: 'Synced',
  conflict: 'Needs review',
  failed: 'Needs review',
  ocr_completed: 'Scanned',
  partially_verified: 'Partly checked',
  verified: 'Checked',
  followup_note_added: 'Note added',
  note_added: 'Note added',
  visit_completed: 'Visit done',
  alert_acknowledged: 'Seen',
  alert_referred: 'Referred',
  location_captured: 'Location saved',
  location_verified: 'Location saved',
  location_missing: 'Location needed',
  critical: 'Urgent',
  high: 'Soon',
  moderate: 'Soon',
  low: 'Routine',
  open: 'New',
  acknowledged: 'Seen',
  referred: 'Referred',
  resolved: 'Done',
  due_today: 'Due now',
  overdue: 'Overdue',
  due_this_week: 'This week',
  completed: 'Done',
  active: 'Active',
  pending: 'Waiting',
  pass: 'Passed',
};

/**
 * Converts snake_case, UPPER_CASE, and status/event codes into plain sentence-case UI labels.
 */
export function humanize(raw: string | null | undefined, fallback = ''): string {
  const text = String(raw ?? '').trim();
  if (!text) return fallback;

  const missingMatch = /^LOCATION_MISSING\s*:\s*(\d+)$/i.exec(text);
  if (missingMatch) {
    return t('status.housesNeedLocation', { count: missingMatch[1] });
  }

  const normalized = text.toLowerCase();
  if (normalized in HUMANIZE_MAP) {
    return HUMANIZE_MAP[normalized];
  }

  if (/^[A-Za-z0-9_]+$/.test(text) && (text.includes('_') || text === text.toUpperCase())) {
    const words = normalized.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : fallback;
  }

  return text;
}
