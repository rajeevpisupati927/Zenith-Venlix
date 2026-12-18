/**
 * Offline daily-life Medicine Reference data for ASHA/ANM workers.
 *
 * Focuses on common everyday illnesses (Fever, Cough, Cold, Diarrhoea,
 * Headache / Body Pain, Acidity / Gas) with concise Medicine Name,
 * Dosage, and Per Day frequency in English, Hinglish, and Hindi.
 *
 * Clinician-assisting reference only — always verify child/pregnancy
 * doses and danger signs with ANM / Medical Officer.
 */

export type MedicineLang = 'en' | 'hinglish' | 'hi';

export interface LocalizedText {
  en: string;
  hinglish?: string;
  hi?: string;
}

export interface MedicineItem {
  medicineId: string;
  name: LocalizedText;
  dosage: LocalizedText;
  perDay: LocalizedText;
}

export interface MedicineTopic {
  id: 'fever' | 'cough' | 'cold' | 'diarrhoea' | 'headache' | 'acidity';
  iconKey: 'fever' | 'cough' | 'cold' | 'diarrhoea' | 'headache' | 'acidity';
  title: LocalizedText;
  shortDescription: LocalizedText;
  medicines: MedicineItem[];
  searchKeywords: string[];
}

export const MEDICINE_LANG_STORAGE_KEY = 'medshield.medicine.lang.v1';

export const MEDICINE_LANG_OPTIONS: ReadonlyArray<{ value: MedicineLang; label: string }> = [
  { value: 'en', label: 'English' },
  { value: 'hinglish', label: 'Hinglish' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
];

export function loadSavedMedicineLang(): MedicineLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(MEDICINE_LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'hinglish' || saved === 'hi') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return 'en';
}

export function saveMedicineLang(lang: MedicineLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEDICINE_LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota/access errors.
  }
}

export function resolveLocalizedText(value: LocalizedText, lang: MedicineLang): string {
  if (lang === 'hinglish') {
    return value.hinglish?.trim() || value.en;
  }
  if (lang === 'hi') {
    return value.hi?.trim() || value.en;
  }
  return value.en;
}

export const MEDICINE_UI_LABELS = {
  screenTitle: {
    en: 'Medicine Reference',
    hinglish: 'Dava ki Jankari',
    hi: 'दवा संदर्भ',
  },
  screenSubtitle: {
    en: 'Daily-life illnesses · Offline quick reference',
    hinglish: 'Rozana ki bimariyan · Offline jankari',
    hi: 'दैनिक बीमारियाँ · ऑफ़लाइन त्वरित संदर्भ',
  },
  safetyBanner: {
    en: 'Clinician-assisting reference only. Confirm child/pregnancy doses and danger signs with ANM/MO.',
    hinglish: 'Sirf sahayak jankari hai. Bachchon/garbhvati ki dose aur danger signs ANM/MO se confirm karein.',
    hi: 'केवल सहायक संदर्भ। बच्चों/गर्भवती महिलाओं की खुराक और खतरे के लक्षण ANM/MO से अवश्य जांचें।',
  },
  languageLabel: {
    en: 'Language',
    hinglish: 'Bhasha',
    hi: 'भाषा',
  },
  searchPlaceholder: {
    en: 'Search fever, cough, cold, diarrhoea, headache, acidity...',
    hinglish: 'Khojein: bukhar, khansi, sardi, dast, sar dard, gas...',
    hi: 'खोजें: बुखार, खांसी, सर्दी, दस्त, सिरदर्द, गैस...',
  },
  noSearchResults: {
    en: 'No matching illness found.',
    hinglish: 'Koi matching bimari nahi mili.',
    hi: 'कोई मेल खाने वाली बीमारी नहीं मिली।',
  },
  lblMedicineName: {
    en: 'Medicine Name',
    hinglish: 'Dava ka Naam',
    hi: 'दवा का नाम',
  },
  lblDosage: {
    en: 'Dosage',
    hinglish: 'Dosage (Matra)',
    hi: 'खुराक',
  },
  lblPerDay: {
    en: 'Per Day',
    hinglish: 'Din Mein Kitni Baar',
    hi: 'प्रति दिन',
  },
} as const;

export const MEDICINE_TOPICS: ReadonlyArray<MedicineTopic> = [
  {
    id: 'fever',
    iconKey: 'fever',
    title: {
      en: 'Fever',
      hinglish: 'Fever (Bukhar)',
      hi: 'बुखार',
    },
    shortDescription: {
      en: 'Body temperature above 37.5 °C (99.5 °F)',
      hinglish: 'Shareer garam lagna ya 37.5 °C se zyada taapman',
      hi: 'शरीर गर्म लगना या 37.5 °C से अधिक तापमान',
    },
    medicines: [
      {
        medicineId: 'Paracetamol 500 mg tablet',
        name: {
          en: 'Paracetamol (500 mg Tablet)',
          hinglish: 'Paracetamol (500 mg Goli)',
          hi: 'पैरासिटामोल (500 mg गोली)',
        },
        dosage: {
          en: 'Adults: 500 mg (1 tablet) | Children (> 2 mo): 10–15 mg/kg (120 mg/5 ml syrup, confirm weight dose with ANM/MO)',
          hinglish: 'Bade: 500 mg (1 goli) | Bachche (> 2 mahine): 10–15 mg/kg (syrup vajan ke hisaab se ANM/MO se confirm karein)',
          hi: 'वयस्क: 500 mg (1 गोली) | बच्चे (> 2 माह): 10–15 mg/kg (वजन के अनुसार सिरप, ANM/MO से पुष्टि करें)',
        },
        perDay: {
          en: '2 to 3 times per day (after food, min 6 hours gap)',
          hinglish: 'Din mein 2 se 3 baar (khane ke baad, 6 ghante ke antar par)',
          hi: 'दिन में 2 से 3 बार (भोजन के बाद, 6 घंटे के अंतर पर)',
        },
      },
    ],
    searchKeywords: ['fever', 'bukhar', 'taap', 'paracetamol', 'बुखार'],
  },
  {
    id: 'cough',
    iconKey: 'cough',
    title: {
      en: 'Cough',
      hinglish: 'Cough (Khansi)',
      hi: 'खांसी',
    },
    shortDescription: {
      en: 'Dry or wet cough; check for fast breathing in children',
      hinglish: 'Sookhi ya balgam wali khansi',
      hi: 'सूखी या बलगम वाली खांसी',
    },
    medicines: [
      {
        medicineId: 'Dextromethorphan 10 mg / 5 ml syrup',
        name: {
          en: 'Dextromethorphan Syrup (Dry Cough)',
          hinglish: 'Dextromethorphan Syrup (Sookhi Khansi)',
          hi: 'डेक्सट्रोमेथॉर्फन सिरप (सूखी खांसी)',
        },
        dosage: {
          en: 'Adults: 10 ml (20 mg) | Children 4–12 yrs: 2.5–5 ml (per MO) | Not for < 4 yrs',
          hinglish: 'Bade: 10 ml (20 mg) | Bachche 4–12 saal: 2.5–5 ml (MO salah se) | < 4 saal ko na dein',
          hi: 'वयस्क: 10 ml (20 mg) | बच्चे 4–12 वर्ष: 2.5–5 ml (MO सलाह से) | < 4 वर्ष को न दें',
        },
        perDay: {
          en: '2 to 3 times per day',
          hinglish: 'Din mein 2 se 3 baar',
          hi: 'दिन में 2 से 3 बार',
        },
      },
      {
        medicineId: 'Ambroxol / Guaifenesin syrup',
        name: {
          en: 'Ambroxol / Guaifenesin Syrup (Wet Cough)',
          hinglish: 'Ambroxol / Guaifenesin Syrup (Balgam wali Khansi)',
          hi: 'एम्ब्रॉक्सोल / ग्वाइफेनेसिन सिरप (बलगम वाली खांसी)',
        },
        dosage: {
          en: 'Adults: 5–10 ml | Children 2–5 yrs: 2.5 ml | 6–12 yrs: 5 ml (confirm with ANM/MO)',
          hinglish: 'Bade: 5–10 ml | Bachche 2–5 saal: 2.5 ml | 6–12 saal: 5 ml (ANM/MO se confirm karein)',
          hi: 'वयस्क: 5–10 ml | बच्चे 2–5 वर्ष: 2.5 ml | 6–12 वर्ष: 5 ml (ANM/MO से पुष्टि करें)',
        },
        perDay: {
          en: '2 to 3 times per day',
          hinglish: 'Din mein 2 se 3 baar',
          hi: 'दिन में 2 से 3 बार',
        },
      },
    ],
    searchKeywords: ['cough', 'khansi', 'syrup', 'dextromethorphan', 'ambroxol', 'खांसी'],
  },
  {
    id: 'cold',
    iconKey: 'cold',
    title: {
      en: 'Cold',
      hinglish: 'Cold (Sardi / Zukam)',
      hi: 'सर्दी (जुकाम)',
    },
    shortDescription: {
      en: 'Runny nose, sneezing, or blocked nose',
      hinglish: 'Naak behna, chheenk aana, ya naak band hona',
      hi: 'नाक बहना, छींक आना, या नाक बंद होना',
    },
    medicines: [
      {
        medicineId: 'Cetirizine 10 mg tablet',
        name: {
          en: 'Cetirizine (10 mg Tablet)',
          hinglish: 'Cetirizine (10 mg Goli)',
          hi: 'सेटिरिज़ीन (10 mg गोली)',
        },
        dosage: {
          en: 'Adults: 10 mg (1 tablet) | Children 2–6 yrs: 2.5 mg (2.5 ml syrup) | 6–12 yrs: 5 mg (half tablet)',
          hinglish: 'Bade: 10 mg (1 goli) | Bachche 2–6 saal: 2.5 mg (2.5 ml) | 6–12 saal: 5 mg (aadhi goli)',
          hi: 'वयस्क: 10 mg (1 गोली) | बच्चे 2–6 वर्ष: 2.5 mg (2.5 ml सिरप) | 6–12 वर्ष: 5 mg (आधी गोली)',
        },
        perDay: {
          en: 'Once daily (preferably at night)',
          hinglish: 'Din mein 1 baar (raat mein)',
          hi: 'दिन में 1 बार (रात में)',
        },
      },
      {
        medicineId: 'Saline Nasal Drops (0.9% NaCl)',
        name: {
          en: 'Normal Saline Nasal Drops (0.9%)',
          hinglish: 'Normal Saline Naak ki Boondein (0.9%)',
          hi: 'नॉर्मल सेलाइन नेज़ल ड्रॉप्स (0.9%)',
        },
        dosage: {
          en: 'Adults & Children: 1 to 2 drops in each nostril',
          hinglish: 'Bade aur Bachche: Dono naak mein 1 se 2 boond',
          hi: 'वयस्क एवं बच्चे: दोनों नाक में 1 से 2 बूंद',
        },
        perDay: {
          en: '2 to 3 times per day',
          hinglish: 'Din mein 2 se 3 baar',
          hi: 'दिन में 2 से 3 बार',
        },
      },
    ],
    searchKeywords: ['cold', 'sardi', 'zukam', 'cetirizine', 'saline', 'सर्दी', 'जुकाम'],
  },
  {
    id: 'diarrhoea',
    iconKey: 'diarrhoea',
    title: {
      en: 'Diarrhoea',
      hinglish: 'Diarrhoea (Dast / Loose Motion)',
      hi: 'दस्त (डायरिया)',
    },
    shortDescription: {
      en: 'Frequent watery stools and dehydration prevention',
      hinglish: 'Patle dast aur pani ki kami rokna',
      hi: 'पतले दस्त और निर्जलीकरण की रोकथाम',
    },
    medicines: [
      {
        medicineId: 'ORS (Oral Rehydration Salts)',
        name: {
          en: 'ORS (1 packet in 1 litre clean water)',
          hinglish: 'ORS (1 packet 1 litre saaf pani mein)',
          hi: 'ORS (1 पैकेट 1 लीटर साफ पानी में)',
        },
        dosage: {
          en: 'Up to 2 years: 50 to 100 ml | 2 years or more: 100 to 200 ml',
          hinglish: '2 saal tak: 50–100 ml | 2 saal ya bade: 100–200 ml',
          hi: '2 वर्ष तक: 50–100 ml | 2 वर्ष या अधिक: 100–200 ml',
        },
        perDay: {
          en: 'After each loose stool (discard solution after 24 hours)',
          hinglish: 'Har patle dast ke baad (24 ghante baad naya ghol banayein)',
          hi: 'प्रत्येक पतले दस्त के बाद (24 घंटे बाद नया घोल बनाएं)',
        },
      },
      {
        medicineId: 'Zinc 20 mg dispersible tablet',
        name: {
          en: 'Zinc (20 mg Dispersible Tablet)',
          hinglish: 'Zinc (20 mg Goli)',
          hi: 'जिंक (20 mg गोली)',
        },
        dosage: {
          en: '2–6 months: half tablet (10 mg) | 6 months–5 years: 1 tablet (20 mg)',
          hinglish: '2–6 mahine: aadhi goli (10 mg) | 6 mahine–5 saal: 1 goli (20 mg)',
          hi: '2–6 महीने: आधी गोली (10 mg) | 6 महीने–5 वर्ष: 1 गोली (20 mg)',
        },
        perDay: {
          en: 'Once daily for 14 days',
          hinglish: 'Din mein 1 baar (poore 14 din)',
          hi: 'दिन में 1 बार (पूरे 14 दिन)',
        },
      },
    ],
    searchKeywords: ['diarrhoea', 'dast', 'loose motion', 'ors', 'zinc', 'दस्त', 'जिंक'],
  },
  {
    id: 'headache',
    iconKey: 'headache',
    title: {
      en: 'Headache / Body Pain',
      hinglish: 'Headache / Badan Dard',
      hi: 'सिरदर्द / बदन दर्द',
    },
    shortDescription: {
      en: 'Mild to moderate headache or body ache',
      hinglish: 'Halka ya madhyam sar dard aur badan dard',
      hi: 'हल्का या मध्यम सिरदर्द और शरीर दर्द',
    },
    medicines: [
      {
        medicineId: 'Paracetamol 500 mg tablet',
        name: {
          en: 'Paracetamol (500 mg Tablet)',
          hinglish: 'Paracetamol (500 mg Goli)',
          hi: 'पैरासिटामोल (500 mg गोली)',
        },
        dosage: {
          en: 'Adults: 500 mg (1 tablet) | Children (> 2 mo): 10–15 mg/kg (syrup per ANM/MO)',
          hinglish: 'Bade: 500 mg (1 goli) | Bachche (> 2 mahine): 10–15 mg/kg (ANM/MO ke anusaar)',
          hi: 'वयस्क: 500 mg (1 गोली) | बच्चे (> 2 माह): 10–15 mg/kg (सिरप ANM/MO अनुसार)',
        },
        perDay: {
          en: '1 to 2 times per day (after food)',
          hinglish: 'Din mein 1 se 2 baar (khane ke baad)',
          hi: 'दिन में 1 से 2 बार (भोजन के बाद)',
        },
      },
    ],
    searchKeywords: ['headache', 'body pain', 'sar dard', 'badan dard', 'paracetamol', 'सिरदर्द'],
  },
  {
    id: 'acidity',
    iconKey: 'acidity',
    title: {
      en: 'Acidity / Gas',
      hinglish: 'Acidity / Gas / Jalan',
      hi: 'एसिडिटी / गैस',
    },
    shortDescription: {
      en: 'Heartburn, stomach burning, or indigestion',
      hinglish: 'Seene mein jalan, pet mein gas ya badhazmi',
      hi: 'सीने में जलन, पेट में गैस या अपच',
    },
    medicines: [
      {
        medicineId: 'Omeprazole 20 mg capsule',
        name: {
          en: 'Omeprazole (20 mg Capsule)',
          hinglish: 'Omeprazole (20 mg Capsule)',
          hi: 'ओमेप्राज़ोल (20 mg कैप्सूल)',
        },
        dosage: {
          en: 'Adults: 20 mg (1 capsule) | Children: Consult MO for paediatric dose',
          hinglish: 'Bade: 20 mg (1 capsule) | Bachche: MO ki salah se',
          hi: 'वयस्क: 20 mg (1 कैप्सूल) | बच्चे: MO की सलाह से',
        },
        perDay: {
          en: 'Once daily (30 minutes before breakfast)',
          hinglish: 'Din mein 1 baar (nashte se 30 minute pehle)',
          hi: 'दिन में 1 बार (नाश्ते से 30 मिनट पहले)',
        },
      },
      {
        medicineId: 'Antacid Gel (Aluminium + Magnesium Hydroxide)',
        name: {
          en: 'Antacid Syrup / Gel',
          hinglish: 'Antacid Syrup / Gel',
          hi: 'एंटासिड सिरप / जेल',
        },
        dosage: {
          en: 'Adults: 10 to 15 ml | Children (> 5 yrs): 5 ml (consult ANM/MO if < 5 yrs)',
          hinglish: 'Bade: 10 se 15 ml | Bachche (> 5 saal): 5 ml (< 5 saal ke liye ANM/MO se poochein)',
          hi: 'वयस्क: 10 से 15 ml | बच्चे (> 5 वर्ष): 5 ml (< 5 वर्ष के लिए ANM/MO से पूछें)',
        },
        perDay: {
          en: '2 times per day (after meals)',
          hinglish: 'Din mein 2 baar (khane ke baad)',
          hi: 'दिन में 2 बार (भोजन के बाद)',
        },
      },
    ],
    searchKeywords: ['acidity', 'gas', 'heartburn', 'omeprazole', 'antacid', 'गैस', 'एसिडिटी'],
  },
];
