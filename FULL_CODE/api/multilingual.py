"""Input-language detection, Telugu/Tenglish clinical normalization, and grounded multilingual replies
for the live Swasthya Saathi API (/v1/ask).

Keeps FULL_CODE/ai/* and evaluation pipelines completely untouched so H5_answers.jsonl and
evaluate.py behavior remain 100% deterministic.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Literal, Tuple

from api.multilingual_sections import SECTION_SUMMARIES as _SECTION_SUMMARIES

Lang = Literal["english", "hinglish", "hindi_script", "tenglish", "telugu_script"]

_TELUGU_SCRIPT_RE = re.compile(r"[\u0C00-\u0C7F]")
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")

# Unambiguous romanized Telugu words (avoid overlapping Hindi words like 'ki', 'ka', 'se').
_TENGLISH_WORDS_RE = re.compile(
    r"\b("
    r"lo|mariyu|enduku|entha|enni|ela|epudu|eppudu|emiti|emi|enti|em|"
    r"undi|undhi|unnayi|unna|unte|untundi|untayi|"
    r"vastunnayi|vastundi|vastondi|vasthundi|ostundi|avutondi|avutundi|"
    r"vachindi|vachindhi|ochindi|ochindhi|vaste|vasthe|oste|osthe|"
    r"pillavadi|pilladu|pillalu|pilla|paapa|papa|bidda|garbhini|garbini|"
    r"thalli|talliki|talli|prasavam|baruvu|vayasu|samasya|"
    r"raktasravam|rakthasravam|raktam|raktham|rakthaheenatha|jvaram|jwaram|"
    r"paalu|taagatledu|thagatledu|taagadam|thagadam|tagadam|"
    r"chestaru|chestunnaru|cheyali|cheyyali|cheyandi|cheste|chesthe|cheppandi|cheppu|"
    r"ivvali|ivvandi|ivvacchu|veyali|veyyali|veyandi|kavali|kaavali|"
    r"ledu|ledhu|lekapothe|kadu|kaadu|oka|okka|roju|rojulu|nela|nelalu|vaaram|varalu|"
    r"chala|baaga|ekkuva|ekuva|takkuva|takuva|taruvata|tarvata|mundu|lopu|paina|kindha|"
    r"gurinchi|kosam|tappakunda|tappanisari|nak|naku|naaku|meeku|meeru|nenu|aithe|ayithe|"
    r"kadupu|noppi|thalatirugudu|thala|vanthulu|virechanalu|pedda|chinna|"
    r"aayasam|murcha|moorcha|spruha|vaapu|vapu|daggu|jalubu|"
    r"teeka|teekalu|mandulu|mandu|goli|golilu|"
    r"teeskoni|teesukovali|tisukovali|vellali|chudali|choodandi|tinali|thagali|manchidi|vaddu"
    r")\b",
    re.IGNORECASE,
)

# Romanized Hindi words commonly used in Hinglish ASHA queries (exclude standalone English words like 'me').
_HINGLISH_WORDS_RE = re.compile(
    r"\b("
    r"hai|hain|kya|kab|kaise|kitna|kitni|kitne|kaun|kyon|kyu|"
    r"karu|kare|karein|karna|karo|karenge|chahiye|chaiye|"
    r"hota|hoti|hote|ho|hona|hogi|honge|"
    r"ke|ki|ko|ka|mein|se|nahi|nai|nhi|mat|aur|aurat|mahila|garbhvati|garbh|"
    r"bachcha|bachche|bachchi|baccha|bacche|bacchi|navjat|shishu|maa|doodh|"
    r"bukhar|bukhaar|jhatke|khoon|ulti|dast|sujan|soojan|pet|saans|chakkar|sar|dard|kamjori|kamzori|"
    r"goli|goliyaan|goliyan|dawai|dava|jaanch|pariksha|tika|teeka|tike|tikakaran|teekakaran|"
    r"mahina|mahine|hafta|hafte|din|dino|saal|abhi|baad|pehle|beech|paas|bahut|bhi|didi|"
    r"pila|pilayen|pilaye|pilana|khilana|bataye|batayein|batao|dikha|dikhaye|dikhayein|"
    r"bhej|bhejna|bhejein|dena|dein|lena|lein|lagwaye|lagwayein|lagana|"
    r"aata|aati|aate|aaya|aaye|aayi|raha|rahe|rahi|gaya|hui|hua|"
    r"mujhe|mera|meri|mere|agar|toh|turant|jaldi|zyada|jyada|kam|tej|halka|"
    r"bada|chota|chhota|mareez|mariz|beemar|bimar|bimari|khatra|khatre"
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
    # Bare "రక్తం" means "blood", not "bleeding". "Blood is coming/flowing" phrases mean bleeding;
    # wording needs review by a native Telugu speaker.
    ("రక్తం వస్తోంది", "bleeding"),
    ("రక్తం వస్తుంది", "bleeding"),
    ("రక్తం వచ్చింది", "bleeding"),
    ("రక్తం పోతోంది", "bleeding"),
    ("రక్తం కారుతోంది", "bleeding"),
    ("రక్తం", "blood"),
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
    ("గుండె నొప్పి", "chest pain heart attack"),
    ("కడుపు నొప్పి", "abdominal pain"),
    ("తలతిరగడం", "dizziness"),
    ("నీరసం", "lethargic weakness"),
    ("టీకాలు", "vaccine vaccination"),
    ("టీకా", "vaccine"),
    ("ప్రసవం", "delivery"),
    ("బరువు", "weight"),
    ("రక్తహీనత", "anaemia"),
    # Romanized Tenglish clinical terms
    ("garbhini", "pregnant"),
    ("garbini", "pregnant"),
    ("raktasravam", "bleeding"),
    ("rakthasravam", "bleeding"),
    ("raktam vastondi", "bleeding"),
    ("raktam vastundi", "bleeding"),
    ("raktam vachindi", "bleeding"),
    ("raktam potondi", "bleeding"),
    ("raktam karutondi", "bleeding"),
    ("raktam kaarutondi", "bleeding"),
    ("raktam", "blood"),
    ("raktham", "blood"),
    ("rakthaheenatha", "anaemia"),
    ("murcha", "convulsions fits"),
    ("moorcha", "convulsions fits"),
    ("jvaram", "fever"),
    ("jwaram", "fever"),
    ("aayasam", "fast breathing difficulty breathing"),
    ("taagatledu", "not drinking"),
    ("thagatledu", "not drinking"),
    ("paalu taagatledu", "not breastfeeding"),
    ("pillavadi", "child baby"),
    ("pilladu", "child baby"),
    ("pillalu", "children"),
    ("bidda", "child baby"),
    ("thalli", "mother"),
    ("talli", "mother"),
    ("prasavam", "delivery"),
    ("baruvu", "weight"),
    ("vanthulu", "vomiting"),
    ("virechanalu", "diarrhoea"),
    ("vaapu", "swelling"),
    ("vapu", "swelling"),
    ("spruha", "consciousness"),
    ("heartattack", "chest pain heart attack"),
    ("gunde noppi", "chest pain heart attack"),
    ("kadupu noppi", "abdominal pain"),
    ("thalatirugudu", "dizziness"),
    ("daggu", "cough"),
    ("teekalu", "vaccine vaccination"),
    ("teeka", "vaccine"),
    ("ekkuva", "high"),
    ("takkuva", "low"),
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


def _build_gloss_re() -> re.Pattern[str]:
    """One regex over every concept entry (longest first, one named group each) + clause breaks."""
    parts = []
    ordered = sorted(enumerate(_TELUGU_CONCEPT_MAP), key=lambda p: len(p[1][0]), reverse=True)
    for idx, (src, _eng) in ordered:
        pat = re.escape(src).replace(r"\ ", r"\s+")
        if _TELUGU_SCRIPT_RE.search(src):
            parts.append(rf"(?P<g{idx}>{pat})")
        else:
            parts.append(rf"(?P<g{idx}>(?<![a-z0-9]){pat}(?![a-z0-9]))")
    parts.append(r"(?P<brk>[,;!?\n]|(?<!\d)\.(?!\d)|(?<![a-z0-9])kaa?ni(?![a-z0-9])|కానీ|కాని)")
    return re.compile("|".join(parts), re.IGNORECASE)


_GLOSS_RE = _build_gloss_re()


def _english_gloss(question: str) -> str:
    """Walk matches in order to emit an English gloss keeping clause breaks as ' . '."""
    out: list[str] = []
    for m in _GLOSS_RE.finditer(question):
        name = m.lastgroup or ""
        if name == "brk":
            if out and out[-1] != ".":
                out.append(".")
        elif name.startswith("g"):
            out.append(_TELUGU_CONCEPT_MAP[int(name[1:])][1])
    while out and out[-1] == ".":
        out.pop()
    return " ".join(out)


def expand_for_pipeline(question: str, lang: Lang) -> str:
    """Add ordered English clinical gloss for Telugu/Tenglish queries without leaking negation across clauses."""
    if lang not in ("telugu_script", "tenglish"):
        return question
    gloss = _english_gloss(question)
    if not gloss.replace(".", "").strip():
        return question
    return f"{question} . {gloss}"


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

    top_id = cited[0] if cited else ""
    sec_summary = _SECTION_SUMMARIES.get(top_id, {}).get(lang)

    # 1. Hard-coded danger escalation
    if escalate or category == "EMERGENCY_HANDLED_BY_DANGER_ENGINE":
        detail = sec_summary if sec_summary else _extract_danger_body(english_answer)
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

    # 5. In-scope protocol answer: return AI-assisted localized summary cleanly (pending native-speaker and clinician review; full English remains in metadata)
    if sec_summary:
        parts = [sec_summary]
        for extra_id in cited[1:]:
            extra_summary = _SECTION_SUMMARIES.get(extra_id, {}).get(lang)
            if extra_summary and extra_summary != sec_summary:
                parts.append(extra_summary)
        return "\n\n".join(parts), meta

    doc_prefix = top_id.split("-")[0] if "-" in top_id else ""
    topic_map = _DOC_TOPIC_PREFIX.get(doc_prefix)
    if topic_map and lang in topic_map:
        return f"{topic_map[lang]} ({cite_str}):\n{english_answer}", meta

    return english_answer, meta
