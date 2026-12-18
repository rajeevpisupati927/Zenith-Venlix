"""Bilingual local-term glossary (Hinglish/Hindi/regional -> protocol English)."""

import re

GLOSSARY = {
    "dast": ["diarrhoea", "loose motions"],
    "bukhar": ["fever"], "jor": ["fever"], "taap": ["fever"], "jvaram": ["fever"],
    "khansi": ["cough"],
    "saans": ["breaths", "breathing"],
    "tez": ["fast"],
    "ulti": ["vomits", "vomiting"],
    "tika": ["vaccine", "immunisation"], "teeka": ["vaccine", "immunisation"],
    "tike": ["vaccine", "immunisation"],
    "jhatke": ["convulsions", "fits"],
    "sujan": ["swelling", "oedema"],
    "pairon": ["feet"], "pair": ["feet", "foot"],
    "pasli chalna": ["chest indrawing", "fast breathing"],
    "khoon ki kami": ["anaemia", "low haemoglobin"],
    "kam wajan": ["low birth weight"], "wajan": ["weight"],
    "nehlana": ["bathe", "bathing"], "nehla": ["bathe", "bathing"],
    "khali pet": ["empty stomach"],
    "exercise": ["physical activity"],
    "jachcha": ["mother", "postnatal"], "maa": ["mother"],
    "operation": ["caesarean"],
    "doodh": ["breast milk", "breastfeeding"],
    "goli": ["tablet"], "jaanch": ["test"],
    "hb": ["haemoglobin"],
    "garbhvati": ["pregnant", "pregnancy"],
    "pregnant": ["pregnancy"], "pregnancy": ["pregnant"],
    "mahine": ["months", "year"], "mahina": ["months"],
    "saal": ["years"], "hafte": ["weeks"], "din": ["days"],
    "chhoot": ["missed", "delayed"],
    "bachcha": ["child", "children", "baby"], "bachche": ["child", "children", "baby"], "bachchi": ["child"],
    "pehla": ["1st"], "pehli": ["1st"],
    "doosra": ["2nd"], "dusra": ["2nd"], "doosri": ["2nd"], "dusri": ["2nd"],
    "teesra": ["3rd"], "tisra": ["3rd"],
    "chautha": ["4th"], "chauthi": ["4th"],
    "poochna": ["ask"],
    "दस्त": ["diarrhoea"], "बुखार": ["fever"], "झटके": ["convulsions"], "सूजन": ["swelling"],
}


def expand(question: str) -> str:
    q = question.lower()
    extra = [
        w
        for k, ws in GLOSSARY.items()
        if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", q)
        for w in ws
    ]
    return question + (" " + " ".join(dict.fromkeys(extra)) if extra else "")
