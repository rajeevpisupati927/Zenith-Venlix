"""Input-language detection, Telugu/Tenglish clinical normalization, and grounded multilingual replies
for the live Swasthya Saathi API (/v1/ask).

Keeps FULL_CODE/ai/* and evaluation pipelines completely untouched so H5_answers.jsonl and
evaluate.py behavior remain 100% deterministic.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Literal, Tuple

Lang = Literal["english", "hinglish", "hindi_script", "tenglish", "telugu_script"]

_TELUGU_SCRIPT_RE = re.compile(r"[\u0C00-\u0C7F]")
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")

# Unambiguous romanized Telugu words (avoid overlapping Hindi words like 'ki', 'ka', 'se').
_TENGLISH_WORDS_RE = re.compile(
    r"\b("
    r"lo|mariyu|enduku|entha|ela|epudu|eppudu|undi|unnayi|unna|"
    r"vastunnayi|vastundi|vastondi|avutondi|avutundi|"
    r"pillavadi|pilladu|pillalu|pilla|paapa|garbhini|"
    r"raktasravam|raktam|jvaram|paalu|taagatledu|taagadam|"
    r"chestaru|chestunnaru|cheyali|ivvali|ivvacchu|kavali|kaavali|"
    r"ledu|ledhu|kadu|kaadu|oka|roju|rojulu|nela|nelalu|vaaram|varalu|"
    r"chala|baaga|kadupu|noppi|thalatirugudu|vanthulu|virechanalu|"
    r"pedda|chinna|aayasam|murcha|spruha|teeskoni|vellali|cheppandi"
    r")\b",
    re.IGNORECASE,
)

# Romanized Hindi words commonly used in Hinglish ASHA queries.
_HINGLISH_WORDS_RE = re.compile(
    r"\b("
    r"hai|hain|kya|kab|kaise|kitna|kitni|kitne|kaun|karu|kare|karein|karna|"
    r"hota|hoti|hote|ho|ke|ki|ko|ka|me|mein|se|par|pe|nahi|nai|aur|aurat|"
    r"mahila|garbhvati|bachcha|bachche|bachchi|navjat|doodh|bukhar|jhatke|"
    r"khoon|ulti|dast|sujan|pet|saans|goli|dawai|jaanch|tika|teeka|tike|"
    r"mahine|hafte|din|dino|saal|abhi|baad|beech|paas|bahut|bhi|didi|"
    r"pila|pilayen|pilaye|batayein|raha|rahe|rahi|gaya|hui|hua"
    r")\b",
    re.IGNORECASE,
)

# Telugu script & Tenglish -> English clinical terms so Akhil's danger/scope/retrieval
# rules catch Telugu/Tenglish emergencies and symptoms reliably without touching FULL_CODE/ai/.
_TELUGU_CONCEPT_MAP: tuple[tuple[str, str], ...] = (
    # Script phrases & terms
    ("గర్భిణి", "pregnant"),
    ("గర్భావతి", "pregnant"),
    ("రక్తస్రావం", "bleeding"),
    ("రక్తం", "bleeding blood"),
    ("మూర్ఛ", "convulsions fits"),
    ("ఫిట్స్", "fits convulsions"),
    ("జ్వరం", "fever"),
    ("శ్వాస", "breathing"),
    ("ఆయాసం", "fast breathing difficulty breathing"),
    ("పాలు తాగట్లేదు", "not breastfeeding"),
    ("పాలు తాగడం లేదు", "not breastfeeding"),
    ("పాలు", "breastfeeding milk"),
    ("అపస్మారక", "unconscious"),
    ("స్పృహ", "consciousness"),
    ("వాంతులు", "vomiting"),
    ("విరేచనాలు", "diarrhoea"),
    ("వాపు", "swelling"),
    ("నవజాత", "newborn"),
    ("శిశువు", "newborn child"),
    ("బిడ్డ", "child baby"),
    ("పిల్లవాడికి", "child"),
    ("పిల్లాడు", "child"),
    ("లేదు", "no"),
    ("మందు", "medicine"),
    ("డోస్", "dose"),
    ("పరీక్ష", "check-up test"),
    ("నెలలు", "months"),
    ("వారాలు", "weeks"),
    ("రోజులు", "days"),
    # Romanized Tenglish clinical terms
    ("garbhini", "pregnant"),
    ("raktasravam", "bleeding"),
    ("raktam", "bleeding blood"),
    ("murcha", "convulsions fits"),
    ("jvaram", "fever"),
    ("aayasam", "fast breathing difficulty breathing"),
    ("taagatledu", "not drinking"),
    ("paalu taagatledu", "not breastfeeding"),
    ("pillavadi", "child baby"),
    ("pilladu", "child baby"),
    ("pillalu", "children"),
    ("bidda", "child baby"),
    ("vanthulu", "vomiting"),
    ("virechanalu", "diarrhoea"),
    ("vaapu", "swelling"),
    ("spruha", "consciousness"),
    ("ledu", "no"),
    ("ledhu", "no"),
    ("mandulu", "medicine"),
    ("mandu", "medicine"),
    ("varalu", "weeks"),
    ("nelalu", "months"),
    ("rojulu", "days"),
)

_LANG_LABELS: Dict[Lang, str] = {
    "english": "English",
    "hinglish": "Hinglish",
    "hindi_script": "Hindi (Devanagari)",
    "tenglish": "Telugu + English (Tenglish)",
    "telugu_script": "Telugu",
}

_SECTION_SUMMARIES: Dict[str, Dict[Lang, str]] = {
    "ANC-1.1": {
        "hinglish": "Pregnancy ka registration 12 hafte ke andar (jitna jaldi ho sake) karein aur EDD = LMP + 280 din calculate karein (ANC-1.1).",
        "hindi_script": "गर्भावस्था का पंजीकरण 12 सप्ताह के भीतर (जितनी जल्दी हो सके) करें और EDD = LMP + 280 दिन से निकालें (ANC-1.1)।",
        "tenglish": "Pregnancy registration 12 varala lopu (entha tvaraga aithe antha tvaraga) cheyandi mariyu EDD = LMP + 280 rojulu ga lekkagattandi (ANC-1.1).",
        "telugu_script": "గర్భధారణ నమోదు 12 వారాల లోపు (వీలైనంత త్వరగా) చేయండి మరియు EDD = LMP + 280 రోజులుగా లెక్కించండి (ANC-1.1).",
    },
    "ANC-1.2": {
        "hinglish": "Kam se kam 4 ANC check-up zaroori hain: 1st (12 hafte ke andar), 2nd (14–26 hafte), 3rd (28–34 hafte), 4th (36 hafte se term tak) (ANC-1.2).",
        "hindi_script": "कम से कम 4 ANC जांच ज़रूरी हैं: 1ली (12 सप्ताह के अंदर), 2री (14–26 सप्ताह), 3री (28–34 सप्ताह), 4थी (36 सप्ताह से प्रसव तक) (ANC-1.2)।",
        "tenglish": "Kanisam 4 ANC check-ups tappanisari: 1st (12 varala lopu), 2nd (14–26 varalu), 3rd (28–34 varalu), 4th (36 varala nundi delivery varaku) (ANC-1.2).",
        "telugu_script": "కనీసం 4 ANC పరీక్షలు తప్పనిసరి: 1వ (12 వారాల లోపు), 2వ (14–26 వారాలు), 3వ (28–34 వారాలు), 4వ (36 వారాల నుండి ప్రసవం వరకు) (ANC-1.2).",
    },
    "ANC-1.3": {
        "hinglish": "Har mahine ki 9 tarikh ko PMSMA par high-risk pregnant women (jaise HIV-positive, high BP, severe anaemia) ko doctor ke paas bhejna hai (ANC-1.3).",
        "hindi_script": "हर महीने की 9 तारीख को PMSMA में उच्च जोखिम वाली गर्भवती महिलाओं (जैसे HIV पॉजिटिव, हाई BP, गंभीर एनीमिया) को डॉक्टर के पास भेजें (ANC-1.3)।",
        "tenglish": "Prati nela 9va tedina PMSMA clinic ku high-risk garbhini mahilalanu (HIV-positive, high BP, severe anaemia lantivi) doctor daggara pampali (ANC-1.3).",
        "telugu_script": "ప్రతి నెల 9వ తేదీన PMSMA వద్దకు high-risk గర్భిణీ మహిళలను (HIV-positive, high BP, తీవ్ర రక్తహీనత వంటివి) డాక్టర్ వద్దకు పంపాలి (ANC-1.3).",
    },
    "ANC-1.4": {
        "hinglish": "Har ANC check-up mein ANM wajan, BP, haemoglobin (Hb), peshab mein protein aur sugar, aur pet ki jaanch (bachche ki growth) karti hai (ANC-1.4).",
        "hindi_script": "हर ANC जांच में ANM वजन, BP, हीमोग्लोबिन (Hb), पेशाब में प्रोटीन व शुगर, और पेट की जांच (बच्चे की वृद्धि) करती हैं (ANC-1.4)।",
        "tenglish": "Prati ANC check-up lo ANM weight, BP, haemoglobin (Hb), urine lo protein mariyu sugar, mariyu kadupu pariksha (baby growth kosam) chestaru (ANC-1.4).",
        "telugu_script": "ప్రతి ANC పరీక్షలో ANM బరువు, BP, హిమోగ్లోబిన్ (Hb), మూత్రంలో ప్రోటీన్ మరియు షుగర్, అలాగే కడుపు పరీక్ష (బిడ్డ ఎదుగుదల కోసం) చేస్తారు (ANC-1.4).",
    },
    "IMM-2.6": {
        "hinglish": "fIPV ke do doses (6 hafte aur 14 hafte) ke beech kam se kam 8 hafte (2 mahine) ka gap hona chahiye; teesra dose 9 mahine par MR-1 ke saath diya jata hai (IMM-2.6).",
        "hindi_script": "fIPV की दो खुराकों (6 सप्ताह और 14 सप्ताह) के बीच कम से कम 8 सप्ताह का अंतर होना चाहिए; तीसरी खुराक 9 महीने पर MR-1 के साथ दी जाती है (IMM-2.6)।",
        "tenglish": "fIPV rendu doses (6 varalu mariyu 14 varalu) madhya kanisam 8 varala gap undali; 3va dose 9 nelala vayasu lo MR-1 tho paatu istaru (IMM-2.6).",
        "telugu_script": "fIPV రెండు మోతాదుల (6 వారాలు మరియు 14 వారాలు) మధ్య కనీసం 8 వారాల గ్యాప్ ఉండాలి; 3వ మోతాదు 9 నెలల వయస్సులో MR-1 తో పాటు ఇస్తారు (IMM-2.6).",
    },
    "HBNC-1.1": {
        "hinglish": "Agar ghar par delivery hui to 7 HBNC visits (Din 1, 3, 7, 14, 21, 28, 42); hospital ya operation (caesarean) delivery mein maa ke ghar aane par Din 3, 7, 14, 21, 28, 42 par visits karein (HBNC-1.1).",
        "hindi_script": "घर पर प्रसव होने पर 7 HBNC विज़िट (दिन 1, 3, 7, 14, 21, 28, 42); अस्पताल या ऑपरेशन (सीज़ेरियन) प्रसव में घर लौटने पर दिन 3, 7, 14, 21, 28, 42 पर विज़िट करें (HBNC-1.1)।",
        "tenglish": "Intlo delivery aithe 7 HBNC visits (Day 1, 3, 7, 14, 21, 28, 42); hospital leda operation (caesarean) delivery aithe intiki vachina taruvata Day 3, 7, 14, 21, 28, 42 rojulalo visit cheyandi (HBNC-1.1).",
        "telugu_script": "ఇంట్లో ప్రసవం అయితే 7 HBNC సందర్శనలు (రోజు 1, 3, 7, 14, 21, 28, 42); ఆసుపత్రి లేదా ఆపరేషన్ (సిజేరియన్) ప్రసవం అయితే ఇంటికి తిరిగి వచ్చిన తర్వాత రోజు 3, 7, 14, 21, 28, 42 తేదీల్లో సందర్శించండి (HBNC-1.1).",
    },
}

_DOC_TOPIC_PREFIX: Dict[str, Dict[Lang, str]] = {
    "ANC": {
        "hinglish": "Pregnancy (ANC) protocol ke mutabik",
        "hindi_script": "गर्भावस्था (ANC) प्रोटोकॉल के अनुसार",
        "tenglish": "Pregnancy (ANC) protocol prakaram",
        "telugu_script": "గర్భధారణ (ANC) ప్రోటోకాల్ ప్రకారం",
    },
    "IMM": {
        "hinglish": "Tikakaran (Immunisation) protocol ke mutabik",
        "hindi_script": "टीकाकरण (Immunisation) प्रोटोकॉल के अनुसार",
        "tenglish": "Teekalu (Immunisation) protocol prakaram",
        "telugu_script": "టీకాలు (Immunisation) ప్రోటోకాల్ ప్రకారం",
    },
    "HBNC": {
        "hinglish": "Navjat aur jachcha (HBNC) protocol ke mutabik",
        "hindi_script": "नवजात और प्रसूता देखभाल (HBNC) प्रोटोकॉल के अनुसार",
        "tenglish": "Puttina bidda mariyu thalli (HBNC) protocol prakaram",
        "telugu_script": "నవజాత శిశువు మరియు తల్లి సంరక్షణ (HBNC) ప్రోటోకాల్ ప్రకారం",
    },
    "NUT": {
        "hinglish": "Poshan / MUAC screening protocol ke mutabik",
        "hindi_script": "पोषण / MUAC स्क्रीनिंग प्रोटोकॉल के अनुसार",
        "tenglish": "Poshana / MUAC screening protocol prakaram",
        "telugu_script": "పోషణ / MUAC స్క्रीనింగ్ ప్రోటోకాల్ ప్రకారం",
    },
    "NCD": {
        "hinglish": "BP aur Sugar (NCD) protocol ke mutabik",
        "hindi_script": "BP और शुगर (NCD) प्रोटोकॉल के अनुसार",
        "tenglish": "BP mariyu Sugar (NCD) protocol prakaram",
        "telugu_script": "BP మరియు షుగర్ (NCD) ప్రోటోకాల్ ప్రకారం",
    },
    "CHD": {
        "hinglish": "Bachchon ki bimari (CHD) protocol ke mutabik",
        "hindi_script": "बच्चों की देखभाल (CHD) प्रोटोकॉल के अनुसार",
        "tenglish": "Pillala aarogya (CHD) protocol prakaram",
        "telugu_script": "పిల్లల ఆరోగ్య (CHD) ప్రోటోకాల్ ప్రకారం",
    },
    "VIS": {
        "hinglish": "Daily visit rules (VIS) ke mutabik",
        "hindi_script": "दैनिक विज़िट नियमों (VIS) के अनुसार",
        "tenglish": "Daily visit rules (VIS) prakaram",
        "telugu_script": "రోజువారీ సందర్శన నియమాలు (VIS) ప్రకారం",
    },
}


def detect_language(question: str) -> Lang:
    """Detect whether input is English, Hinglish, Hindi Devanagari, Tenglish, or Telugu script."""
    if _TELUGU_SCRIPT_RE.search(question):
        return "telugu_script"
    if _DEVANAGARI_RE.search(question):
        return "hindi_script"
    if _TENGLISH_WORDS_RE.search(question):
        return "tenglish"
    if _HINGLISH_WORDS_RE.search(question):
        return "hinglish"
    return "english"


def expand_for_pipeline(question: str, lang: Lang) -> str:
    """Append English clinical keywords for Telugu/Tenglish queries so safety/retrieval fire accurately."""
    if lang not in ("telugu_script", "tenglish"):
        return question

    q_lower = question.lower()
    additions: list[str] = []
    for src, eng in _TELUGU_CONCEPT_MAP:
        if _TELUGU_SCRIPT_RE.search(src):
            if src in question:
                additions.append(eng)
        else:
            if re.search(rf"(?<!\w){re.escape(src)}(?!\w)", q_lower):
                additions.append(eng)

    if not additions:
        return question
    deduped = " ".join(dict.fromkeys(additions))
    return f"{question} {deduped}"


def _extract_danger_body(english_answer: str) -> str:
    if "Danger sign" in english_answer:
        idx = english_answer.index("Danger sign")
        body = english_answer[idx:]
        body = re.sub(r"\s*Inform the ANM/MO now\.?\s*$", "", body).strip()
        return body
    return english_answer


def localize_reply(result: Dict[str, Any], lang: Lang) -> Tuple[str, Dict[str, Any]]:
    """Return (localized_answer_text, language_metadata) preserving all clinical numbers & citations."""
    english_answer = str(result.get("answer_text") or result.get("answer") or "")
    cited = list(result.get("cited_section_ids") or result.get("source_ids") or [])
    category = str(result.get("category") or "")
    escalate = bool(result.get("escalate", False))
    refused = bool(result.get("refused", False))

    meta: Dict[str, Any] = {
        "detected_language": lang,
        "language_label": _LANG_LABELS[lang],
        "english_protocol_answer": english_answer,
    }

    if lang == "english":
        return english_answer, meta

    cite_str = ", ".join(cited) if cited else "SCP-1.2"

    # 1. Hard-coded danger escalation
    if escalate or category == "EMERGENCY_HANDLED_BY_DANGER_ENGINE":
        detail = _extract_danger_body(english_answer)
        urgency = result.get("urgency")
        if urgency == "SAME_DAY_MO":
            templates = {
                "hinglish": f"AAJ HI ANM / Medical Officer (PHC) ko dikhayein aur refer karein ({cite_str}). {detail}",
                "hindi_script": f"आज ही ANM / मेडिकल ऑफिसर (PHC) को दिखाएं और रेफर करें ({cite_str})। {detail}",
                "tenglish": f"EE ROJE ANM / Medical Officer (PHC) ku chupinchi refer cheyandi ({cite_str}). {detail}",
                "telugu_script": f"ఈ రోజే ANM / మెడికల్ ఆఫీసర్ (PHC) కు చూపించి రిఫర్ చేయండి ({cite_str}). {detail}",
            }
        else:
            templates = {
                "hinglish": f"TURANT Chandrapuri District Hospital refer karein (108/102 call karein). ANM/MO ko abhi batayein ({cite_str}). {detail}",
                "hindi_script": f"तुरंत चंद्रापुरी जिला अस्पताल रेफर करें (108/102 पर कॉल करें)। अभी ANM/MO को सूचित करें ({cite_str})। {detail}",
                "tenglish": f"VENTANE Chandrapuri District Hospital ku refer cheyandi (108/102 call cheyandi). ANM/MO ku ippude cheppandi ({cite_str}). {detail}",
                "telugu_script": f"వెంటనే చంద్రాపురి జిల్లా ఆసుపత్రికి రిఫర్ చేయండి (108/102 కు కాల్ చేయండి). ANM/MO కి ఇప్పుడే తెలియజేయండి ({cite_str}). {detail}",
            }
        return templates[lang], meta

    # 2. Insufficient information
    if category == "INSUFFICIENT_INFORMATION":
        templates = {
            "hinglish": "Protocol mein is sawaal ka poora jawab nahi hai. Kripya PHC ke Medical Officer ya apni ANM se poochein (SCP-1.2, SCP-1.3).",
            "hindi_script": "प्रोटोकॉल में इस प्रश्न का पर्याप्त विवरण नहीं है। कृपया PHC के मेडिकल ऑफिसर या अपनी ANM से पूछें (SCP-1.2, SCP-1.3)।",
            "tenglish": "Protocol lo ee prashnaku saraina samacharam ledu. Dayachesi PHC lo Medical Officer leda mee ANM ni adagandi (SCP-1.2, SCP-1.3).",
            "telugu_script": "ప్రోటోకాల్‌లో ఈ ప్రశ్నకు సరిపడా సమాచారం లేదు. దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా మీ ANM ని అడగండి (SCP-1.2, SCP-1.3).",
        }
        return templates[lang], meta

    # 3. Out-of-scope refusal
    if refused or category == "OUT_OF_SCOPE":
        templates = {
            "hinglish": f"Yeh mere ASHA protocol book ke scope se bahar hai ({cite_str}). Kripya PHC ke Medical Officer ya ANM se poochein. Agar koi danger sign ho to turant refer karein (ESC-1.1).",
            "hindi_script": f"यह मेरी ASHA प्रोटोकॉल पुस्तक के दायरे से बाहर है ({cite_str})। कृपया PHC के मेडिकल ऑफिसर या ANM से पूछें। कोई खतरे का लक्षण हो तो तुरंत रेफर करें (ESC-1.1)।",
            "tenglish": f"Idi naa ASHA protocol book paridhi bayata undi ({cite_str}). Dayachesi PHC Medical Officer leda ANM ni adagandi. Danger signs unte ventane refer cheyandi (ESC-1.1).",
            "telugu_script": f"ఇది నా ASHA ప్రోటోకాల్ పుస్తక పరిధి బయట ఉంది ({cite_str}). దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా ANM ని అడగండి. ప్రమాద సంకేతాలు ఉంటే వెంటనే రిఫర్ చేయండి (ESC-1.1).",
        }
        return templates[lang], meta

    # 4. Clarification required
    if category == "CLARIFICATION_REQUIRED":
        templates = {
            "hinglish": f"Sahi dose/rule batane ke liye kripya aur jaankari dein (jaise umar, wajan ya reading) ({cite_str}): {english_answer}",
            "hindi_script": f"सही नियम बताने के लिए कृपया अधिक जानकारी दें (जैसे उम्र, वजन या रीडिंग) ({cite_str}): {english_answer}",
            "tenglish": f"Sariyaina rule cheppadaniki dayachesi marinta vivaralu ivvandi (vayasu, baruvu leda reading) ({cite_str}): {english_answer}",
            "telugu_script": f"సరైన నియమం చెప్పడానికి దయచేసి మరిన్ని వివరాలు ఇవ్వండి (వయస్సు, బరువు లేదా రీడింగ్) ({cite_str}): {english_answer}",
        }
        return templates[lang], meta

    # 5. In-scope protocol answer: use verified section translation if available, else
    #    prepend a localized protocol header followed by the exact grounded rule & numbers.
    top_id = cited[0] if cited else ""
    if top_id in _SECTION_SUMMARIES and lang in _SECTION_SUMMARIES[top_id]:
        localized_lead = _SECTION_SUMMARIES[top_id][lang]
        return f"{localized_lead}\n\n[{top_id}] {english_answer}", meta

    doc_prefix = top_id.split("-")[0] if "-" in top_id else ""
    topic_map = _DOC_TOPIC_PREFIX.get(doc_prefix)
    if topic_map and lang in topic_map:
        return f"{topic_map[lang]} ({cite_str}):\n{english_answer}", meta

    return english_answer, meta
