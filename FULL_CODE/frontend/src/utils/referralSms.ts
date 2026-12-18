/**
 * Emergency & Referral SMS builders for MedShield.
 *
 * - buildCompactReferralSms: single-segment GSM-safe (<= 160 chars) summary for 2G outbox.
 * - buildCaseEmergencySms: structured, deterministic, case-specific localized emergency SMS
 *   populated strictly from verified patient/household/ASHA fields (never inventing clinical data).
 */

import { normalizeDialablePhone, SAMPLE_EMERGENCY_SMS_RECIPIENT } from '../config/emergencyContacts';

export const MAX_REFERRAL_SMS_CHARS = 160;

export type EmergencySmsLanguage =
  | 'english'
  | 'hinglish'
  | 'hindi_script'
  | 'telugu_script'
  | 'tenglish';

export interface CompactReferralSmsInput {
  sectionIds?: string[];
  ashaId?: string;
  village?: string;
  memberId?: string;
  summaryHint?: string;
  facility?: string;
}

export interface CaseEmergencySmsInput {
  patientName?: string | null;
  memberId?: string | null;
  householdId?: string | null;
  ageDays?: number | null;
  ageLabel?: string | null;
  village?: string | null;
  dangerSign?: string | null;
  sectionIds?: string[];
  measurements?: string | null;
  ashaContact?: string | null;
  ashaName?: string | null;
  ashaId?: string | null;
  language?: string | null;
}

interface SmsTemplateLabels {
  header: string;
  patient: string;
  location: string;
  dangerSign: string;
  measurements: string;
  request: string;
  asha: string;
  defaultDanger: string;
}

const SMS_TEMPLATES: Record<EmergencySmsLanguage, SmsTemplateLabels> = {
  english: {
    header: 'EMERGENCY — MedShield',
    patient: 'Patient',
    location: 'Location',
    dangerSign: 'Danger sign',
    measurements: 'Readings',
    request: 'Please arrange urgent medical assessment.',
    asha: 'ASHA',
    defaultDanger: 'Emergency danger sign detected',
  },
  hinglish: {
    header: 'EMERGENCY — MedShield',
    patient: 'Mareez',
    location: 'Gaon/Location',
    dangerSign: 'Khatre ka lakshan',
    measurements: 'Jaanch',
    request: 'Kripya turant medical jaanch ki vyavastha karein.',
    asha: 'ASHA',
    defaultDanger: 'Emergency danger sign paya gaya',
  },
  hindi_script: {
    header: 'आपातकाल (EMERGENCY) — MedShield',
    patient: 'रोगी',
    location: 'स्थान',
    dangerSign: 'खतरे का लक्षण',
    measurements: 'जांच',
    request: 'कृपया तुरंत चिकित्सकीय जांच की व्यवस्था करें।',
    asha: 'आशा',
    defaultDanger: 'आपातकालीन खतरे का लक्षण पाया गया',
  },
  telugu_script: {
    header: 'అత్యవసర సమాచారం (EMERGENCY) — MedShield',
    patient: 'రోగి',
    location: 'గ్రామం/ప్రాంతం',
    dangerSign: 'ప్రమాద లక్షణం',
    measurements: 'కొలతలు',
    request: 'దయచేసి తక్షణ వైద్య పరీక్షకు ఏర్పాట్లు చేయండి.',
    asha: 'ఆశా',
    defaultDanger: 'అత్యవసర ప్రమాద లక్షణం గుర్తించబడింది',
  },
  tenglish: {
    header: 'EMERGENCY — MedShield',
    patient: 'Patient',
    location: 'Location',
    dangerSign: 'Danger sign',
    measurements: 'Readings',
    request: 'Dayachesi ventane medical assessment erpatu cheyandi.',
    asha: 'ASHA',
    defaultDanger: 'Emergency danger sign gurtinchabadindi',
  },
};

const ESC_SECTION_LABELS: Record<string, string> = {
  'ESC-1.1': 'Immediate emergency referral required (ESC-1.1)',
  'ESC-1.2': 'Severe bleeding / shock sign (ESC-1.2)',
  'ESC-1.3': 'Convulsions / unconsciousness (ESC-1.3)',
  'ESC-1.4': 'Severe headache / blurred vision / high BP (ESC-1.4)',
  'ESC-2.1': 'Pregnancy bleeding danger sign (ESC-2.1)',
  'ESC-2.2': 'Pregnancy convulsions / eclampsia sign (ESC-2.2)',
  'ESC-2.3': 'High BP in pregnancy (ESC-2.3)',
  'ESC-2.4': 'Reduced foetal movement / leaking (ESC-2.4)',
  'ESC-2.5': 'Breathing difficulty / severe anaemia in pregnancy (ESC-2.5)',
  'ESC-2.6': 'Prolonged labour / cord or placenta danger (ESC-2.6)',
  'ESC-2.7': 'Postpartum haemorrhage / heavy bleeding (ESC-2.7)',
  'ESC-3.1': 'Obstetric emergency referral (ESC-3.1)',
  'ESC-3.4': 'Fast breathing / chest indrawing (ESC-3.4)',
  'ESC-4.1': 'Newborn danger sign (ESC-4.1)',
  'ESC-4.2': 'Newborn poor feeding / lethargy (ESC-4.2)',
  'ESC-4.3': 'Newborn hypothermia / cold baby (ESC-4.3)',
  'ESC-5.1': 'Child convulsions / lethargy (ESC-5.1)',
  'ESC-5.2': 'Child fast breathing / pneumonia danger (ESC-5.2)',
  'ESC-5.3': 'Child severe dehydration / persistent vomiting (ESC-5.3)',
  'ESC-6.1': 'Adult severe hypertension / chest pain (ESC-6.1)',
  'ESC-6.2': 'Adult hypoglycaemia / hyperglycaemia danger (ESC-6.2)',
};

function cleanField(value: string | null | undefined, maxLen: number): string {
  if (!value) return '';
  return value
    .replace(/[\r\n|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function normalizeEmergencySmsLanguage(raw?: string | null): EmergencySmsLanguage {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'telugu_script' || v === 'telugu' || v === 'te') return 'telugu_script';
  if (v === 'tenglish') return 'tenglish';
  if (v === 'hindi_script' || v === 'hindi' || v === 'hi') return 'hindi_script';
  if (v === 'hinglish') return 'hinglish';
  return 'english';
}

export function formatVerifiedAge(ageDays?: number | null): string {
  if (typeof ageDays !== 'number' || !Number.isFinite(ageDays) || ageDays < 0) {
    return '';
  }
  if (ageDays < 30) {
    const d = Math.max(0, Math.round(ageDays));
    return `${d}d`;
  }
  if (ageDays < 730) {
    const m = Math.max(1, Math.floor(ageDays / 30));
    return `${m}m`;
  }
  const y = Math.floor(ageDays / 365);
  return `${y} yrs`;
}

export function resolveDangerSignLabel(
  explicitDangerSign?: string | null,
  sectionIds?: string[],
  fallback?: string,
): string {
  const cleanExplicit = cleanField(explicitDangerSign, 90);
  if (cleanExplicit) return cleanExplicit;
  for (const rawId of sectionIds || []) {
    const id = (rawId || '').trim().toUpperCase();
    if (ESC_SECTION_LABELS[id]) {
      return ESC_SECTION_LABELS[id];
    }
  }
  const firstId = (sectionIds || []).map((s) => cleanField(s, 14)).filter(Boolean)[0];
  if (firstId) {
    return `${fallback || 'Emergency danger sign'} (${firstId})`;
  }
  return fallback || 'Emergency danger sign detected';
}

export function buildCaseEmergencySms(input: CaseEmergencySmsInput): string {
  const lang = normalizeEmergencySmsLanguage(input.language);
  const t = SMS_TEMPLATES[lang];

  const name = cleanField(input.patientName, 40);
  const memberId = cleanField(input.memberId, 20);
  const householdId = cleanField(input.householdId, 20);
  const age = cleanField(input.ageLabel, 16) || formatVerifiedAge(input.ageDays);

  let patientLineValue = '';
  if (name && age) {
    patientLineValue = `${name}, ${age}`;
  } else if (name) {
    patientLineValue = name;
  } else if (memberId && age) {
    patientLineValue = `ID ${memberId}, ${age}`;
  } else if (memberId) {
    patientLineValue = `ID ${memberId}`;
  } else if (householdId) {
    patientLineValue = `HH ${householdId}`;
  }

  const village = cleanField(input.village, 40);
  const dangerSign = resolveDangerSignLabel(input.dangerSign, input.sectionIds, t.defaultDanger);
  const measurements = cleanField(input.measurements, 64);

  const ashaContact = cleanField(input.ashaContact, 24);
  const ashaName = cleanField(input.ashaName, 32);
  const ashaId = cleanField(input.ashaId, 18);
  const ashaParts = [ashaName, ashaId ? `(${ashaId})` : '', ashaContact].filter(Boolean);
  const ashaValue = ashaParts.join(' ');

  const lines: string[] = [t.header];
  if (patientLineValue) {
    lines.push(`${t.patient}: ${patientLineValue}`);
  }
  if (village) {
    lines.push(`${t.location}: ${village}`);
  }
  lines.push(`${t.dangerSign}: ${dangerSign}`);
  if (measurements) {
    lines.push(`${t.measurements}: ${measurements}`);
  }
  lines.push(t.request);
  if (ashaValue) {
    lines.push(`${t.asha}: ${ashaValue}`);
  }

  return lines.join('\n');
}

export function buildCompactReferralSms(input: CompactReferralSmsInput): string {
  const facility = cleanField(input.facility, 28) || 'Chandrapuri DH / 108';
  const sec = (input.sectionIds || [])
    .map((s) => cleanField(s, 14))
    .filter(Boolean)
    .slice(0, 2)
    .join(',');
  const asha = cleanField(input.ashaId, 14);
  const village = cleanField(input.village, 18);
  const member = cleanField(input.memberId, 14);
  const hint = cleanField(input.summaryHint, 64);

  const parts: string[] = [`URGENT REFERRAL -> ${facility}`];
  if (sec) parts.push(`Sec:${sec}`);
  if (asha) parts.push(`ASHA:${asha}`);
  if (village) parts.push(`Vlg:${village}`);
  if (member) parts.push(`ID:${member}`);
  if (hint) parts.push(hint);

  let msg = parts.join(' | ');
  if (msg.length <= MAX_REFERRAL_SMS_CHARS) {
    return msg;
  }

  // Progressively trim optional hint first to preserve facility + section + worker metadata within 160 chars.
  const withoutHintParts = parts.filter((p) => p !== hint);
  const base = withoutHintParts.join(' | ');
  if (!hint) {
    return base.slice(0, MAX_REFERRAL_SMS_CHARS).trim();
  }
  const remaining = MAX_REFERRAL_SMS_CHARS - base.length - 3;
  if (remaining >= 10) {
    return `${base} | ${hint.slice(0, remaining).trim()}`;
  }
  return base.slice(0, MAX_REFERRAL_SMS_CHARS).trim();
}

export function buildSmsLaunchUri(body: string, recipient = ''): string {
  const cleanRecipient = normalizeDialablePhone(recipient);
  const encodedBody = encodeURIComponent(body.slice(0, MAX_REFERRAL_SMS_CHARS));
  return cleanRecipient ? `sms:${cleanRecipient}?body=${encodedBody}` : `sms:?body=${encodedBody}`;
}

export function buildEmergencySmsLaunchUri(
  body: string,
  recipient: string = SAMPLE_EMERGENCY_SMS_RECIPIENT,
): string {
  const cleanRecipient = normalizeDialablePhone(recipient);
  const encodedBody = encodeURIComponent(body);
  return cleanRecipient ? `sms:${cleanRecipient}?body=${encodedBody}` : `sms:?body=${encodedBody}`;
}
