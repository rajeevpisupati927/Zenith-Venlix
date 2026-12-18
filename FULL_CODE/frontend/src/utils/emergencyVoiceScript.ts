/**
 * Deterministic, case-specific localized voice script builder for MedShield
 * automated outbound emergency voice calls.
 */
import { formatVerifiedAge, resolveDangerSignLabel } from './referralSms';

export type SupportedVoiceLanguage =
  | 'english'
  | 'hinglish'
  | 'hindi_script'
  | 'telugu_script'
  | 'tenglish'
  | 'marathi_script'
  | 'bengali_script';

export interface EmergencyVoiceScriptInput {
  patientName?: string | null;
  memberId?: string | null;
  ageDays?: number | null;
  ageLabel?: string | null;
  village?: string | null;
  dangerSign?: string | null;
  sectionIds?: string[];
  verifiedDetails?: string | null;
  ashaName?: string | null;
  ashaId?: string | null;
  ashaContact?: string | null;
  language?: string | null;
}

export interface EmergencyVoiceScriptResult {
  language: string;
  supported: boolean;
  ttsLocale: string | null;
  script: string;
  unsupportedReason: string | null;
}

const LOCALE_MAP: Record<SupportedVoiceLanguage, string> = {
  english: 'en-IN',
  hinglish: 'hi-IN',
  hindi_script: 'hi-IN',
  telugu_script: 'te-IN',
  tenglish: 'te-IN',
  marathi_script: 'mr-IN',
  bengali_script: 'bn-IN',
};

const ALIASES: Record<string, SupportedVoiceLanguage> = {
  en: 'english',
  'en-in': 'english',
  english: 'english',
  hi: 'hindi_script',
  'hi-in': 'hindi_script',
  hindi: 'hindi_script',
  hindi_script: 'hindi_script',
  hinglish: 'hinglish',
  te: 'telugu_script',
  'te-in': 'telugu_script',
  telugu: 'telugu_script',
  telugu_script: 'telugu_script',
  tenglish: 'tenglish',
  mr: 'marathi_script',
  'mr-in': 'marathi_script',
  marathi: 'marathi_script',
  marathi_script: 'marathi_script',
  bn: 'bengali_script',
  'bn-in': 'bengali_script',
  bengali: 'bengali_script',
  bengali_script: 'bengali_script',
};

function clean(value: string | null | undefined, maxLen = 80): string {
  if (!value) return '';
  return value.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen).trim();
}

export function buildEmergencyVoiceScript(input: EmergencyVoiceScriptInput): EmergencyVoiceScriptResult {
  const rawLang = (input.language || 'english').trim().toLowerCase();
  const lang = ALIASES[rawLang];
  if (!lang) {
    return {
      language: rawLang,
      supported: false,
      ttsLocale: null,
      script: '',
      unsupportedReason: `Requested voice language '${input.language}' is not supported without falling back to English.`,
    };
  }

  const name = clean(input.patientName, 40);
  const memberId = clean(input.memberId, 20);
  const age = clean(input.ageLabel, 20) || formatVerifiedAge(input.ageDays);
  const village = clean(input.village, 40);
  const danger = resolveDangerSignLabel(input.dangerSign, input.sectionIds);
  const details = clean(input.verifiedDetails, 80);
  const asha = clean(input.ashaContact, 24) || clean(input.ashaId, 20);
  const ttsLocale = LOCALE_MAP[lang];

  let script = '';
  if (lang === 'telugu_script') {
    const p = name || (memberId ? `సభ్యుని ఐడి ${memberId}` : 'రోగి');
    const a = age ? `, వయసు ${age}` : '';
    const v = village ? `, గ్రామం ${village}` : '';
    const d = details ? ` ధృవీకరించిన వివరాలు: ${details}.` : '';
    const c = asha ? ` ఆశా సంప్రదింపు: ${asha}.` : '';
    script = `మెడ్ షీల్డ్ నుండి అత్యవసర హెచ్చరిక. ${p}${a}${v}. గుర్తించిన ప్రమాద లక్షణం: ${danger}.${d} దయచేసి తక్షణ వైద్య పరీక్షకు ఏర్పాట్లు చేయండి.${c} ఇది ఆశా కార్యకర్త నుండి స్వయంచాలక అత్యవసర సమాచారం.`;
  } else if (lang === 'tenglish') {
    const p = name || (memberId ? `member ID ${memberId}` : 'Patient');
    const a = age ? `, age ${age}` : '';
    const v = village ? `, village ${village}` : '';
    const d = details ? ` Verified readings: ${details}.` : '';
    const c = asha ? ` ASHA contact: ${asha}.` : '';
    script = `MedShield nundi emergency alert. ${p}${a}${v}. Gurtinchina danger sign: ${danger}.${d} Dayachesi ventane medical assessment erpatu cheyandi.${c} Idi ASHA worker nundi automated emergency notification.`;
  } else if (lang === 'hindi_script') {
    const p = name || (memberId ? `सदस्य आईडी ${memberId}` : 'रोगी');
    const a = age ? `, उम्र ${age}` : '';
    const v = village ? `, ग्राम ${village}` : '';
    const d = details ? ` प्रमाणित विवरण: ${details}।` : '';
    const c = asha ? ` आशा संपर्क: ${asha}।` : '';
    script = `मेडशील्ड से आपातकालीन सूचना। ${p}${a}${v}। पाया गया खतरे का लक्षण: ${danger}।${d} कृपया तुरंत चिकित्सकीय जांच की व्यवस्था करें।${c} यह आशा कार्यकर्ता की ओर से स्वचालित आपातकालीन सूचना है।`;
  } else if (lang === 'hinglish') {
    const p = name || (memberId ? `member ID ${memberId}` : 'Mareez');
    const a = age ? `, umr ${age}` : '';
    const v = village ? `, gaon ${village}` : '';
    const d = details ? ` Verified readings: ${details}.` : '';
    const c = asha ? ` ASHA contact: ${asha}.` : '';
    script = `MedShield se emergency alert. ${p}${a}${v}. Paya gaya khatre ka lakshan: ${danger}.${d} Kripya turant medical jaanch ki vyavastha karein.${c} Yeh ASHA worker ki taraf se automated emergency notification hai.`;
  } else if (lang === 'marathi_script') {
    const p = name || (memberId ? `सदस्य आयडी ${memberId}` : 'रुग्ण');
    const a = age ? `, वय ${age}` : '';
    const v = village ? `, गाव ${village}` : '';
    const d = details ? ` प्रमाणित तपशील: ${details}.` : '';
    const c = asha ? ` आशा संपर्क: ${asha}.` : '';
    script = `मेडशील्ड कडून आपत्कालीन सूचना. ${p}${a}${v}. आढळलेले धोक्याचे लक्षण: ${danger}.${d} कृपया तात्काळ वैद्यकीय तपासणीची व्यवस्था करा.${c} ही आशा कार्यकर्तीकडून स्वयंचलित आपत्कालीन सूचना आहे.`;
  } else if (lang === 'bengali_script') {
    const p = name || (memberId ? `সদস্য আইডি ${memberId}` : 'রোগী');
    const a = age ? `, বয়স ${age}` : '';
    const v = village ? `, গ্রাম ${village}` : '';
    const d = details ? ` যাচাইকৃত তথ্য: ${details}।` : '';
    const c = asha ? ` আশা যোগাযোগ: ${asha}।` : '';
    script = `মেডশিল্ড থেকে জরুরি সতর্কতা। ${p}${a}${v}। শনাক্ত বিপদচিহ্ন: ${danger}।${d} অনুগ্রহ করে দ্রুত চিকিৎসার ব্যবস্থা করুন।${c} এটি আশা কর্মীর পক্ষ থেকে স্বয়ংক্রিয় জরুরি বার্তা।`;
  } else {
    const p = name ? `Patient ${name}` : memberId ? `Patient ID ${memberId}` : 'Patient';
    const a = age ? `, aged ${age}` : '';
    const v = village ? `, from ${village}` : '';
    const d = details ? ` ${details}.` : '';
    const c = asha ? ` ASHA callback: ${asha}.` : '';
    script = `Emergency alert from MedShield. ${p}${a}${v}. The identified danger sign is ${danger}.${d} Please arrange urgent medical assessment.${c} This is an automated emergency notification from the ASHA worker.`;
  }

  return {
    language: lang,
    supported: true,
    ttsLocale,
    script: script.trim(),
    unsupportedReason: null,
  };
}
