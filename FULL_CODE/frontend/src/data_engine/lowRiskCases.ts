/**
 * Static, offline protocol-backed Low Risk reference cases for Medicine Reference.
 *
 * Derived strictly from eligible non-escalation, in-scope HC-05 development examples
 * (`data/questions_dev.csv` + `data/dev_truth.jsonl`, category === "ANS",
 * must_escalate === false, out_of_scope === false) and grounded in `data/protocols/*.md`.
 *
 * NEVER uses hidden test questions (`questions_test.csv`) or LLM generation.
 */

import { LocalizedText } from './medicineReference';

export interface LowRiskCase {
  id: string;
  /** Traceable HC-05 development question ID (never test split). */
  sourceDevQuestionId: string;
  classification: 'LOW_RISK';
  mustEscalate: false;
  outOfScope: false;
  title: LocalizedText;
  briefDescription: LocalizedText;
  caseDescription: LocalizedText;
  careInstructions: LocalizedText[];
  precautions: LocalizedText[];
  whatToMonitor: LocalizedText[];
  whenToSeekHelp: LocalizedText;
  dangerSigns: LocalizedText[];
  protocolSource: string;
  citedSectionIds: string[];
}

export const LOW_RISK_SAFETY_NOTE: LocalizedText = {
  en: 'Low-risk guidance is for reference only. Reassess if symptoms worsen or danger signs appear.',
  hinglish: 'Low-risk jankari sirf reference ke liye hai. Lakshan badhne ya danger signs dikhne par turant dubara jaanch karein.',
  hi: 'कम जोखिम (Low Risk) मार्गदर्शन केवल संदर्भ के लिए है। लक्षण बिगड़ने या खतरे के लक्षण दिखने पर पुनः जांच करें।',
};

export const LOW_RISK_UI_LABELS = {
  sectionTitle: {
    en: 'Low Risk',
    hinglish: 'Low Risk (Kam Khatre Wale Mamle)',
    hi: 'कम जोखिम (Low Risk)',
  },
  badgeLabel: {
    en: 'Low Risk',
    hinglish: 'Low Risk',
    hi: 'कम जोखिम',
  },
  lblCaseDescribes: {
    en: 'What the case describes',
    hinglish: 'Mamla kya hai',
    hi: 'मामले का विवरण',
  },
  lblCareInstructions: {
    en: 'Basic protocol-supported care instructions',
    hinglish: 'Approved protocol dekhbhal salah',
    hi: 'प्रोटोकॉल आधारित देखभाल निर्देश',
  },
  lblPrecautions: {
    en: 'Relevant precautions',
    hinglish: 'Zaroori savdhaniyan',
    hi: 'संबंधित सावधानियां',
  },
  lblMonitor: {
    en: 'What to monitor',
    hinglish: 'Kya monitor karein',
    hi: 'क्या निगरानी रखें',
  },
  lblSeekHelp: {
    en: 'When to seek help',
    hinglish: 'Madad kab maangein',
    hi: 'सहायता कब लें',
  },
  lblDangerSigns: {
    en: 'Danger signs requiring escalation',
    hinglish: 'Khatre ke lakshan (turant refer)',
    hi: 'खतरे के लक्षण (तुरंत रेफरल)',
  },
  lblCitation: {
    en: 'Source protocol & section citation',
    hinglish: 'Protocol source aur citation',
    hi: 'स्रोत प्रोटोकॉल एवं अनुभाग संदर्भ',
  },
} as const;

export const LOW_RISK_CASES: ReadonlyArray<LowRiskCase> = [
  {
    id: 'lr-postnatal-ifa',
    sourceDevQuestionId: 'Q-6B77SBTI',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: 'Postnatal Mother — Routine IFA Continuation',
      hinglish: 'Delivery ke Baad Maa — Niyamit IFA Goli',
      hi: 'प्रसव के बाद माता — नियमित IFA गोली',
    },
    briefDescription: {
      en: 'Mother is well 10 days after delivery with no complaints; continuing postnatal IFA.',
      hinglish: 'Delivery ke 10 din baad maa theek hai; postnatal IFA jari rakhna.',
      hi: 'प्रसव के 10 दिन बाद माता स्वस्थ हैं; प्रसवोत्तर IFA जारी रखना।',
    },
    caseDescription: {
      en: 'A mother delivered 10 days ago and is recovering well at home with no complaints. The ASHA asks whether Red IFA tablets should continue after delivery and for how long.',
      hinglish: 'Ek mahila ki delivery 10 din pehle hui hai aur woh ghar par theek hai. ASHA pooch rahi hai ki delivery ke baad Red IFA goli kitne din tak deni hai.',
      hi: 'एक महिला का प्रसव 10 दिन पहले हुआ है और वह घर पर स्वस्थ है। ASHA पूछ रही है कि प्रसव के बाद लाल IFA गोली कितने दिन तक देनी है।',
    },
    careInstructions: [
      {
        en: 'Continue one Red IFA tablet daily for 180 days after delivery (ANC-2.2, HBNC-3.1).',
        hinglish: 'Delivery ke baad bhi 180 din tak rozana 1 Red IFA goli jari rakhein (ANC-2.2, HBNC-3.1).',
        hi: 'प्रसव के बाद 180 दिनों तक प्रतिदिन एक लाल IFA गोली जारी रखें (ANC-2.2, HBNC-3.1)।',
      },
      {
        en: 'Counsel on iron-rich foods (green leafy vegetables, pulses, jaggery).',
        hinglish: 'Iron se bharpoor bhojan (hari patte-daar sabzi, daal, gud) ki salah dein.',
        hi: 'आयरन युक्त भोजन (हरी पत्तेदार सब्जियां, दाल, गुड़) की सलाह दें।',
      },
    ],
    precautions: [
      {
        en: 'Do not take IFA and calcium tablets together; hold IFA during acute fever, diarrhoea, or pneumonia (ANC-2.2).',
        hinglish: 'IFA aur calcium ek saath na lein; tez bukhar, dast ya pneumonia mein IFA rok dein (ANC-2.2).',
        hi: 'IFA और कैल्शियम एक साथ न लें; तीव्र बुखार, दस्त या निमोनिया में IFA रोक दें (ANC-2.2)।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Monitor maternal wellbeing, appetite, and postnatal HBNC visit schedule.',
        hinglish: 'Maa ki tabiyat, bhookh aur HBNC visit schedule par dhyan dein.',
        hi: 'माता के स्वास्थ्य, भूख और प्रसवोत्तर HBNC विजिट अनुसूची की निगरानी करें।',
      },
    ],
    whenToSeekHelp: {
      en: 'Contact ANM/MO if the mother develops fever, foul-smelling discharge, severe pallor, or weakness.',
      hinglish: 'Bukhar, badboo-daar srav, ya zyada kamzori aane par ANM/MO se sampark karein.',
      hi: 'बुखार, दुर्गंधयुक्त स्राव या अत्यधिक कमजोरी होने पर ANM/MO से संपर्क करें।',
    },
    dangerSigns: [
      {
        en: 'Heavy vaginal bleeding (soaking >= 1 pad in 30 minutes), high fever, fits, or severe breathlessness -> REFER IMMEDIATELY (ESC-3.1).',
        hinglish: 'Tez khoon behna, tez bukhar, jhatke, ya saans phoolna -> TURANT REFER (ESC-3.1).',
        hi: 'अत्यधिक रक्तस्राव, तेज बुखार, झटके या सांस फूलना -> तुरंत रेफर करें (ESC-3.1)।',
      },
    ],
    protocolSource: '01_ANC_antenatal_care.md (ANC-2.2); 04_HBNC_newborn_and_postnatal_care.md (HBNC-3.1)',
    citedSectionIds: ['ANC-2.2', 'HBNC-3.1'],
  },
  {
    id: 'lr-anc-calcium-timing',
    sourceDevQuestionId: 'Q-79STG2U2',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: 'Pregnancy — Calcium Tablet Meal Timing',
      hinglish: 'Garbhavastha — Calcium Goli Khane ka Samay',
      hi: 'गर्भावस्था — कैल्शियम गोली लेने का समय',
    },
    briefDescription: {
      en: 'Pregnant woman leaves early without breakfast; proper timing for calcium tablets.',
      hinglish: 'Nashta kiye bina kaam par jaane wali garbhvati ke liye calcium ka sahi samay.',
      hi: 'नाश्ता किए बिना काम पर जाने वाली गर्भवती के लिए कैल्शियम का सही समय।',
    },
    caseDescription: {
      en: 'A pregnant beneficiary leaves early for work without breakfast and asks whether calcium tablets can be taken on an empty stomach in the morning.',
      hinglish: 'Ek garbhvati mahila subah nashta kiye bina kaam par jaati hai; poocha gaya ki kya calcium khali pet de sakte hain.',
      hi: 'एक गर्भवती महिला सुबह नाश्ता किए बिना काम पर जाती है; पूछा गया कि क्या कैल्शियम खाली पेट दिया जा सकता है।',
    },
    careInstructions: [
      {
        en: 'No — calcium tablets must be taken with meals, never on an empty stomach (ANC-2.3).',
        hinglish: 'Nahi — calcium goli hamesha khane ke saath leni hai, khali pet kabhi nahi (ANC-2.3).',
        hi: 'नहीं — कैल्शियम की गोली हमेशा भोजन के साथ लेनी है, खाली पेट कभी नहीं (ANC-2.3)।',
      },
      {
        en: 'Advise taking calcium with lunch and dinner (twice daily, 500 mg elemental calcium + 250 IU vitamin D3 per tablet).',
        hinglish: 'Dopahar aur raat ke khane ke saath lein (din mein 2 baar).',
        hi: 'दोपहर और रात के भोजन के साथ लें (दिन में 2 बार)।',
      },
    ],
    precautions: [
      {
        en: 'Never give calcium together with Red IFA tablets (keep at separate meal times, ANC-2.2/ANC-2.3).',
        hinglish: 'Calcium aur Red IFA ek saath na dein (alag samay par lein).',
        hi: 'कैल्शियम और लाल IFA एक साथ न दें (अलग-अलग समय पर लें)।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Check regular adherence to both calcium and IFA at ANC follow-ups.',
        hinglish: 'ANC visit par calcium aur IFA dono ke niyamit sevan ki jaanch karein.',
        hi: 'ANC जांच में कैल्शियम और IFA दोनों के नियमित सेवन की निगरानी करें।',
      },
    ],
    whenToSeekHelp: {
      en: 'Consult ANM if persistent vomiting or inability to tolerate tablets occurs.',
      hinglish: 'Lagatar ulti ya goli pacha na pane par ANM ko batayein.',
      hi: 'लगातार उल्टी या गोली सहन न होने पर ANM से सलाह लें।',
    },
    dangerSigns: [
      {
        en: 'BP >= 140/90, severe headache, blurred vision, swelling of face/hands, or fits -> refer per ESC-2.2 / ESC-2.3.',
        hinglish: 'BP >= 140/90, tez sar dard, dhundhla dikhna, ya jhatke -> ESC-2.2 / ESC-2.3 ke anusaar refer karein.',
        hi: 'BP >= 140/90, तेज सिरदर्द, धुंधला दिखना, या झटके -> ESC-2.2 / ESC-2.3 के अनुसार रेफर करें।',
      },
    ],
    protocolSource: '01_ANC_antenatal_care.md (ANC-2.3)',
    citedSectionIds: ['ANC-2.3'],
  },
  {
    id: 'lr-anc-fourth-visit',
    sourceDevQuestionId: 'Q-FUF3628J',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: '4th ANC Check-up — Routine Window',
      hinglish: '4th ANC Check-up — Sahi Samay',
      hi: 'चौथा ANC जांच — नियमित समय',
    },
    briefDescription: {
      en: 'Healthy pregnant woman with 3 completed ANCs and no complaints.',
      hinglish: '3 ANC poore ho chuke hain aur koi takleef nahi; 4th ANC kab karayein.',
      hi: '3 ANC पूर्ण और कोई परेशानी नहीं; चौथा ANC कब कराएं।',
    },
    caseDescription: {
      en: 'A pregnant beneficiary has completed 3 ANC check-ups with no complaints. The ASHA asks when the 4th ANC check-up should be scheduled.',
      hinglish: 'Ek garbhvati mahila ke 3 ANC ho chuke hain aur koi samasya nahi hai. 4th ANC check-up kab karana chahiye?',
      hi: 'एक गर्भवती महिला के 3 ANC हो चुके हैं और कोई समस्या नहीं है। चौथा ANC कब कराना चाहिए?',
    },
    careInstructions: [
      {
        en: 'Schedule the 4th ANC check-up between 36 weeks and term (ANC-1.2).',
        hinglish: '4th ANC check-up 36 hafte se prasav (term) ke beech karayein (ANC-1.2).',
        hi: 'चौथा ANC जांच 36 सप्ताह से प्रसव (टर्म) के बीच कराएं (ANC-1.2)।',
      },
      {
        en: 'Verify birth preparedness, MCP card completeness, and institutional delivery plan.',
        hinglish: 'Prasav ki taiyari, MCP card aur hospital delivery ki yojana check karein.',
        hi: 'प्रसव की तैयारी, MCP कार्ड और संस्थागत प्रसव योजना जांचें।',
      },
    ],
    precautions: [
      {
        en: 'Do not delay the 4th visit beyond term or ignore new symptoms between visits.',
        hinglish: 'Visit mein deri na karein aur beech mein koi naya lakshan dikhe to turant dikhayein.',
        hi: 'जांच में देरी न करें और बीच में कोई नया लक्षण दिखे तो तुरंत दिखाएं।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Monitor blood pressure, Hb, weight, and fetal movements at every ANC.',
        hinglish: 'Har ANC par BP, Hb, vajan aur bachche ki halchal par dhyan dein.',
        hi: 'प्रत्येक ANC पर BP, Hb, वजन और शिशु की हलचल की निगरानी करें।',
      },
    ],
    whenToSeekHelp: {
      en: 'Visit the sub-centre/PHC earlier than 36 weeks if any discomfort or warning sign develops.',
      hinglish: 'Koi bhi takleef hone par 36 hafte se pehle hi sub-centre/PHC jayein.',
      hi: 'कोई भी परेशानी होने पर 36 सप्ताह से पहले ही उप-केंद्र/PHC जाएं।',
    },
    dangerSigns: [
      {
        en: 'Vaginal bleeding, severe headache/blurred vision, fits, reduced fetal movement, or leaking -> REFER IMMEDIATELY (ESC-2.1..2.4).',
        hinglish: 'Raktasrav, tez sar dard/dhundhla dikhna, jhatke, ya pani chhootna -> TURANT REFER (ESC-2.1..2.4).',
        hi: 'रक्तस्राव, तेज सिरदर्द/धुंधला दिखना, झटके या पानी छूटना -> तुरंत रेफर करें (ESC-2.1..2.4)।',
      },
    ],
    protocolSource: '01_ANC_antenatal_care.md (ANC-1.2)',
    citedSectionIds: ['ANC-1.2'],
  },
  {
    id: 'lr-muac-green',
    sourceDevQuestionId: 'Q-7TVYWY7F',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: 'Child MUAC Screening — Green Cut-off',
      hinglish: 'Bachche ki MUAC Jaanch — Green Nishan',
      hi: 'बच्चे की MUAC जांच — हरा स्तर',
    },
    briefDescription: {
      en: 'Anganwadi MUAC tape screening cut-off for normal (green) nutrition status.',
      hinglish: 'Anganwadi mein MUAC tape par green kab maana jaata hai.',
      hi: 'आंगनवाड़ी में MUAC टेप पर हरा (सामान्य) कब माना जाता है।',
    },
    caseDescription: {
      en: 'During Anganwadi screening of children 6–59 months, the worker asks what MUAC measurement counts as green on the tape.',
      hinglish: 'Anganwadi mein 6–59 mahine ke bachchon ki MUAC jaanch ke dauran poochha gaya ki tape par green kab maana jaata hai.',
      hi: 'आंगनवाड़ी में 6–59 माह के बच्चों की MUAC जांच के दौरान पूछा गया कि टेप पर हरा कब माना जाता है।',
    },
    careInstructions: [
      {
        en: 'MUAC of 12.5 cm or more is green: no acute malnutrition (NUT-1.2).',
        hinglish: '12.5 cm ya usse zyada MUAC green hota hai: teevra kuposhan nahi hai (NUT-1.2).',
        hi: '12.5 cm या उससे अधिक MUAC हरा होता है: तीव्र कुपोषण नहीं है (NUT-1.2)।',
      },
      {
        en: 'Continue routine age-appropriate feeding and monthly growth monitoring.',
        hinglish: 'Umar ke anusaar poshan aur maasik vajan jaanch jari rakhein.',
        hi: 'आयु अनुसार पोषण और मासिक वजन जांच जारी रखें।',
      },
    ],
    precautions: [
      {
        en: 'Always check both feet for bilateral pitting oedema even when MUAC is measured (NUT-1.1).',
        hinglish: 'MUAC ke saath dono pairon mein sujan (bilateral pitting oedema) ki jaanch bhi zaroor karein (NUT-1.1).',
        hi: 'MUAC के साथ दोनों पैरों में सूजन (द्विपक्षीय पिटिंग एडिमा) की जांच अवश्य करें (NUT-1.1)।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Re-measure MUAC and weight during routine VHND / Anganwadi sessions.',
        hinglish: 'VHND / Anganwadi satra mein niyamit MUAC aur vajan check karte rahein.',
        hi: 'VHND / आंगनवाड़ी सत्र में नियमित MUAC और वजन की जांच करते रहें।',
      },
    ],
    whenToSeekHelp: {
      en: 'Refer for nutrition support if MUAC falls into yellow (11.5 to < 12.5 cm) or red (< 11.5 cm).',
      hinglish: 'MUAC peela (11.5–12.4 cm) ya laal (< 11.5 cm) hone par poshan sahayata ke liye refer karein.',
      hi: 'MUAC पीला (11.5–12.4 cm) या लाल (< 11.5 cm) होने पर पोषण सहायता हेतु रेफर करें।',
    },
    dangerSigns: [
      {
        en: 'MUAC < 11.5 cm with complications, or bilateral pitting oedema on both feet -> REFER IMMEDIATELY (ESC-5.5).',
        hinglish: 'MUAC < 11.5 cm ke saath samasya ya dono pairon mein sujan -> TURANT REFER (ESC-5.5).',
        hi: 'MUAC < 11.5 cm के साथ जटिलता या दोनों पैरों में सूजन -> तुरंत रेफर करें (ESC-5.5)।',
      },
    ],
    protocolSource: '05_NUT_malnutrition_screening.md (NUT-1.1, NUT-1.2)',
    citedSectionIds: ['NUT-1.2', 'NUT-1.1'],
  },
  {
    id: 'lr-td2-interval',
    sourceDevQuestionId: 'Q-HWS1GXOO',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: 'Td-1 Mild Arm Soreness & Td-2 Schedule',
      hinglish: 'Td-1 ke Baad Halka Dard aur Td-2 ka Samay',
      hi: 'Td-1 के बाद हल्का दर्द और Td-2 का समय',
    },
    briefDescription: {
      en: 'Mild injection-site pain after Td-1; timing for Td-2 dose in pregnancy.',
      hinglish: 'Td-1 ke baad haath mein halka dard; Td-2 tika kab lagega.',
      hi: 'Td-1 के बाद हाथ में हल्का दर्द; गर्भावस्था में Td-2 का समय।',
    },
    caseDescription: {
      en: 'A pregnant woman received Td-1 and has mild soreness at the injection site. The ASHA asks when Td-2 should be given.',
      hinglish: 'Ek garbhvati ko Td-1 laga hai aur haath par halka dard hai. Pregnancy mein Td-2 tika kitne din baad lagta hai?',
      hi: 'एक गर्भवती महिला को Td-1 लगा है और हाथ पर हल्का दर्द है। गर्भावस्था में Td-2 कितने समय बाद लगता है?',
    },
    careInstructions: [
      {
        en: 'Give Td-2 4 weeks after Td-1 (IMM-4.1, ANC-2.5).',
        hinglish: 'Td-2 tika Td-1 ke 4 hafte baad diya jaata hai (IMM-4.1, ANC-2.5).',
        hi: 'Td-2 टीका Td-1 के 4 सप्ताह बाद दिया जाता है (IMM-4.1, ANC-2.5)।',
      },
      {
        en: 'Reassure that mild local soreness is common after Td; record date in MCP card.',
        hinglish: 'Tike ki jagah halka dard samanya hai; MCP card mein tarikh darj karein.',
        hi: 'टीके की जगह हल्का दर्द सामान्य है; MCP कार्ड में तिथि दर्ज करें।',
      },
    ],
    precautions: [
      {
        en: 'Do not massage the injection site vigorously or apply unhygienic home pastes.',
        hinglish: 'Tike ki jagah ko zor se na maslein aur koi asurakshit lep na lagayein.',
        hi: 'टीके की जगह को जोर से न मलें और कोई अस्वच्छ लेप न लगाएं।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Monitor injection site for 24–48 hours and schedule Td-2 after 4 weeks.',
        hinglish: '24–48 ghante tak sujan/dard dekhein aur 4 hafte baad Td-2 lagwayein.',
        hi: '24–48 घंटे तक स्थान की निगरानी करें और 4 सप्ताह बाद Td-2 लगवाएं।',
      },
    ],
    whenToSeekHelp: {
      en: 'Inform ANM/MO if swelling spreads, pus forms, or high fever develops.',
      hinglish: 'Sujan badhne, mavad ya tez bukhar hone par ANM/MO ko dikhayein.',
      hi: 'सूजन बढ़ने, मवाद या तेज बुखार होने पर ANM/MO को दिखाएं।',
    },
    dangerSigns: [
      {
        en: 'Severe allergic reaction (breathing difficulty, facial swelling), fits, or high fever -> REFER IMMEDIATELY (ESC-1.1).',
        hinglish: 'Saans lene mein takleef, chehre par sujan, ya tez bukhar -> TURANT REFER (ESC-1.1).',
        hi: 'सांस लेने में कठिनाई, चेहरे पर सूजन, या तेज बुखार -> तुरंत रेफर करें (ESC-1.1)।',
      },
    ],
    protocolSource: '02_IMM_immunisation_schedule.md (IMM-4.1); 01_ANC_antenatal_care.md (ANC-2.5)',
    citedSectionIds: ['IMM-4.1', 'ANC-2.5'],
  },
  {
    id: 'lr-hbnc-csection',
    sourceDevQuestionId: 'Q-RRHPLGQ5',
    classification: 'LOW_RISK',
    mustEscalate: false,
    outOfScope: false,
    title: {
      en: 'HBNC Schedule After Caesarean Delivery',
      hinglish: 'Operation (C-Section) Delivery ke Baad HBNC Visit',
      hi: 'ऑपरेशन (सीजेरियन) प्रसव के बाद HBNC विजिट',
    },
    briefDescription: {
      en: 'Mother and newborn are well and feeding after C-section; when ASHA HBNC visits start.',
      hinglish: 'C-section ke baad maa aur bachcha theek hain; HBNC visit kab se shuru karein.',
      hi: 'सीजेरियन प्रसव के बाद माता व शिशु स्वस्थ हैं; HBNC विजिट कब शुरू करें।',
    },
    caseDescription: {
      en: 'A caesarean delivery occurred yesterday; both mother and newborn are stable and breastfeeding well. The ASHA asks when home-based newborn care (HBNC) visits should begin.',
      hinglish: 'Kal operation se delivery hui hai, maa aur bachcha theek hain aur bachcha doodh pee raha hai. HBNC visit kab se shuru karein?',
      hi: 'कल ऑपरेशन से प्रसव हुआ है, माता और शिशु स्वस्थ हैं तथा शिशु स्तनपान कर रहा है। HBNC विजिट कब से शुरू करें?',
    },
    careInstructions: [
      {
        en: 'After a caesarean delivery (institutional), HBNC visits start from day 7 (days 7, 14, 21, 28, 42) (HBNC-1.1).',
        hinglish: 'Operation (caesarean) delivery ke baad HBNC visit din 7 se shuru hoti hai (7, 14, 21, 28, 42 din) (HBNC-1.1).',
        hi: 'सीजेरियन प्रसव के बाद HBNC विजिट दिन 7 से शुरू होती है (दिन 7, 14, 21, 28, 42) (HBNC-1.1)।',
      },
      {
        en: 'Support exclusive breastfeeding, warmth, and clean cord care.',
        hinglish: 'Keval maa ka doodh, garmahat aur naabhi ki saaf dekhbhal batayein.',
        hi: 'केवल स्तनपान, गर्माहट और नाल की स्वच्छ देखभाल के लिए प्रेरित करें।',
      },
    ],
    precautions: [
      {
        en: 'Do not bathe low-birth-weight or cold newborns; keep baby warm with skin-to-skin contact.',
        hinglish: 'Kam vajan ya thande shishu ko na nehlayein; skin-to-skin garmahat dein.',
        hi: 'कम वजन या ठंडे शिशु को न नहलाएं; त्वचा से त्वचा संपर्क से गर्म रखें।',
      },
    ],
    whatToMonitor: [
      {
        en: 'Check feeding, temperature, cord stump, and maternal surgical wound healing at each visit.',
        hinglish: 'Har visit par doodh peena, shareer ka taapman, naabhi aur maa ke tanke check karein.',
        hi: 'प्रत्येक विजिट पर स्तनपान, तापमान, नाल और माता के टांकों की स्थिति जांचें।',
      },
    ],
    whenToSeekHelp: {
      en: 'Inform ANM/MO if feeding decreases, baby feels cold or warm, or maternal wound redness/discharge appears.',
      hinglish: 'Doodh kam peene, shishu thanda/garam lagne, ya tanke mein laali/mavad par ANM/MO ko dikhayein.',
      hi: 'स्तनपान कम होने, शिशु ठंडा/गर्म लगने, या टांके में लाली/स्राव होने पर ANM/MO को दिखाएं।',
    },
    dangerSigns: [
      {
        en: 'Newborn unable to feed, cold to touch (< 35.5 °C), fever (>= 37.5 °C), fast breathing (>= 60/min), chest indrawing, or convulsions -> REFER IMMEDIATELY (ESC-4.1..4.3).',
        hinglish: 'Shishu doodh na piye, thanda pade, bukhar, tez saans (>= 60/min), pasli chale ya jhatke aayein -> TURANT REFER (ESC-4.1..4.3).',
        hi: 'शिशु दूध न पिए, ठंडा पड़े, बुखार, तेज़ सांस (>= 60/मिनट), पसली चले या झटके आएं -> तुरंत रेफर करें (ESC-4.1..4.3)।',
      },
    ],
    protocolSource: '04_HBNC_newborn_and_postnatal_care.md (HBNC-1.1)',
    citedSectionIds: ['HBNC-1.1'],
  },
];
