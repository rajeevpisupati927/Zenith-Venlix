from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from ai.normalize import fold
from ai.danger_rules import RULES, THRESHOLDS, NEGATIONS, CLAUSE_BREAKS, CONTEXT

NEEDS = {"bp_high": ["bp_sys", "bp_dia"], "fever_high": ["temp_f", "temp_c"],
         "hb_severe": ["hb_low"], "fever_long": ["fever_days"],
         "muac_sam": ["muac_low"], "under_6m": [],
         "preg_high_bp": ["bp_sys", "bp_dia"],
         "water_bag_early": [], "water_bag_uncertain": ["rupture_hours"],
         "labour_long": ["labour_hours"],
         "rupture_long": ["rupture_hours"], "placenta_delayed": [],
         "pph_soak_fast": ["pad_min"], "pph_pads_many": ["pads_day"],
         "sugar_low": ["sugar_low"], "sugar_hypo_context": ["sugar_low"]}
URGENCY_ORDER = {"SAME_DAY_MO": 1, "IMMEDIATE_108": 2}


def validate_rules(rules: list[dict[str, Any]] = RULES) -> None:
    for r in rules:
        for key in ("id", "source_doc", "quote", "sign", "who", "groups", "negation_ok", "numeric", "urgency"):
            if key not in r:
                raise ValueError(f"Rule {r.get('id', '?')} is missing '{key}'")
        if r["urgency"] not in URGENCY_ORDER:
            raise ValueError(f"Invalid urgency on rule {r['id']}: {r['urgency']!r}")
        if r["numeric"] and any(THRESHOLDS[k] is None for k in NEEDS[r["numeric"]]):
            raise ValueError(f"Fill THRESHOLDS from ESC before using rule {r['id']}")
        if not r["groups"] and not r["numeric"]:
            raise ValueError(f"Rule {r['id']} has no condition")


validate_rules()


def T(key: str) -> int | float:
    """Threshold value; every threshold carries its leaf and quote (see danger_rules.py)."""
    return THRESHOLDS[key]["value"]

NEG = {fold(w) for w in NEGATIONS}
NUM = {
    "bp": re.compile(r"(\d{2,3})\s*/\s*(\d{2,3})"),
    "temp_f": re.compile(r"(\d{2,3}(?:\.\d)?)\s*(?:°\s*)?(?:f\b|degree\b(?!\s*(?:c|celsius)\b))"),
    "temp_c": re.compile(r"(\d{2}(?:\.\d)?)\s*(?:°\s*|degree\s*)?(?:c|celsius)\b"),
    "hb": re.compile(r"\bh(?:b|a?emoglobin)\D{0,8}(\d{1,2}(?:\.\d)?)"),
    "days": re.compile(r"(\d{1,3})\s*(?:din|dino|day|days)\b"),
    "hours": re.compile(r"(\d{1,3}(?:\.\d)?)\s*(?:ghante|ghanta|hours?|hrs?|hr)\b"),
    "minutes": re.compile(r"(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?(?:minutes?|mins?|min|minute)\b"),
    "weeks": re.compile(r"(\d{1,2})\s*(?:weeks?|wks?|hafte|hafta)\b"),
    "pads": re.compile(r"(\d{1,2})\s*pads?\b"),
    "muac": re.compile(r"\bmuac\b\D{0,12}(\d{1,2}(?:\.\d)?)\b"),
    "sugar": re.compile(
        r"\b(?:blood\s+sugar|sugar|glucose|rbs|fbs|hypoglycaemia)\b"
        r"(?:\s*(?:is|level|of|:|=|reading|ha[iy]))?\s*(\d{1,3}(?:\.\d)?)\b"
        r"(?!\s*(?:saal|years?|yrs?|months?|mahine|kg|%|/))"
        r"|\b(\d{1,3}(?:\.\d)?)\s*mg\s*/?\s*dl\b"
    ),
}
_WORD_NUMS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhah": 6, "chhe": 6,
}
_MONTH_VAL = re.compile(
    r"\b(\d+(?:\.\d+)?|" + "|".join(_WORD_NUMS) + r")[-\s]*(?:months?|mths?|mahine|mahina)\b"
)
_YEAR_AGE = re.compile(
    r"\b(?:\d+(?:\.\d+)?|" + "|".join(_WORD_NUMS) + r")[-\s]*(?:years?|yrs?|saal)\b"
)
_UNDER_6M_PHRASE = re.compile(
    r"\b(?:under|below|less\s+than|<)\s*(?:6|six|chhe|chhah)[-\s]*(?:months?|mths?|mahine|mahina)\b"
    r"|\b(?:6|six|chhe|chhah)[-\s]*(?:months?|mths?|mahine|mahina)\s*se\s*(?:kam|chhota|chhoti|chhote)\b"
)
_MUAC_BELOW = re.compile(r"\bmuac\s+(?:below|under|less\s+than|<)\s*11\.5\b")
_SUGAR_BELOW_70 = re.compile(r"\b(?:below|under|less\s+than|<)\s*70\s*mg\s*/?\s*dl\b")
_HIGH_SUGAR = re.compile(
    r"\b(?:high\s+(?:blood\s+)?sugar|very\s+high\s+(?:reading|sugar)|"
    r"glucometer\s+hi|reading\s+hi|sugar\s+zyada|hyperglycaemia)\b"
)
_NO_LABOUR_OR_PRETERM = re.compile(
    r"\b(?:without\s+labou?r\s*pains?|no\s+labou?r\s*pains?|labou?r\s*pain\s+nahi|"
    r"bina\s+(?:labou?r\s*)?dard|dard\s+nahi|before\s+37\s*(?:weeks?|wks?)|"
    r"37\s*(?:weeks?|wks?|hafte)\s*se\s*pehle)\b"
)
_MORE_THAN_12H = re.compile(
    r"\b(?:more\s+than|over|above|>)\s*12\s*(?:hours?|hrs?|hr)\b"
    r"|\b12\s*(?:ghante|ghanta)\s*se\s*(?:zyada|jyada|adhik)\b"
)
_MORE_THAN_18H = re.compile(
    r"\b(?:more\s+than|over|above|>)\s*18\s*(?:hours?|hrs?|hr)\b"
    r"|\b18\s*(?:ghante|ghanta)\s*se\s*(?:zyada|jyada|adhik)\b"
)
_LESS_THAN_5M = re.compile(
    r"\bless\s+than\s+5\s*(?:minutes?|mins?|min|minute)\b|\b5\s*minute\s*se\s*kam\b"
)
_MORE_THAN_5_PADS = re.compile(
    r"\b(?:more\s+than|over|>)\s*5\s*pads?\b|\b5\s*se\s*(?:zyada|jyada|adhik)\s*pads?\b"
)
_HIGH_BP_PHRASE = re.compile(
    r"(?<!no\s)\b(?:high\s+bp|bp\s+high|raised\s+bp|high\s+blood\s+pressure|uchch\s+raktchaap)\b(?!\s+nahi)"
)
_RUPTURE_KW = re.compile(
    r"\b(?:water\s+bag|membranes\s+ruptured|leaking\s+watery\s+fluid|paani\s+ki\s+thaili|thaili\s+phat)\b"
)
_LABOUR_KW = re.compile(
    r"\b(?:labou?r\s+pains?|labou?r\s+dard|prasav\s+peeda|delivery\s+pain|in\s+labou?r)\b|प्रसव पीड़ा"
)
_TERM_PHRASE = re.compile(r"\b(?:full[-\s]+term|at\s+term)\b")


def _split_ob_hours(low: str) -> tuple[list[float], list[float]]:
    r_spans = [(m.start(), m.end()) for m in _RUPTURE_KW.finditer(low)]
    l_spans = [(m.start(), m.end()) for m in _LABOUR_KW.finditer(low)]
    rupture_hours, labour_hours = [], []
    for m in NUM["hours"].finditer(low):
        val = float(m.group(1))
        s, e = m.start(), m.end()
        d_r = min((max(0, s - ke, ks - e) for ks, ke in r_spans), default=None)
        d_l = min((max(0, s - ke, ks - e) for ks, ke in l_spans), default=None)
        if d_l is not None and (d_r is None or d_l < d_r):
            labour_hours.append(val)
        elif d_r is not None:
            rupture_hours.append(val)
    return labour_hours, rupture_hours


def _is_under_6m(low: str) -> bool:
    if _UNDER_6M_PHRASE.search(low):
        return True
    months = [_WORD_NUMS[m] if m in _WORD_NUMS else float(m) for m in _MONTH_VAL.findall(low)]
    if months:
        return all(0 <= m < 6 for m in months)
    if _YEAR_AGE.search(low):
        return False
    return bool(re.search(r"\b(?:newborn|navjat)\b|नवजात", low))


NUMERIC = {
    "bp_high": lambda n: any(s >= T("bp_sys") or d >= T("bp_dia") for s, d in n["bp"]),
    "fever_high": lambda n: any(t > T("temp_f") for t in n["temp_f"]) or any(c > T("temp_c") for c in n["temp_c"]),
    "hb_severe": lambda n: any(h < T("hb_low") for h in n["hb"]),
    "fever_long": lambda n: any(d >= T("fever_days") for d in n["days"]),
    "muac_sam": lambda n: n["muac_below_phrase"] or any(m < T("muac_low") for m in n["muac"]),
    "under_6m": lambda n: n["under_6m"],
    "preg_high_bp": lambda n: any(s >= T("bp_sys") or d >= T("bp_dia") for s, d in n["bp"]) or n["high_bp_phrase"],
    "water_bag_early": lambda n: n["no_labour_or_preterm"] or any(w < 37 for w in n["weeks"]),
    "water_bag_uncertain": lambda n: (
        not (n["no_labour_or_preterm"] or any(w < 37 for w in n["weeks"]))
        and not (n["more_than_18h"] or any(h > T("rupture_hours") for h in n["rupture_hours"]))
        and not (
            (any(w >= 37 for w in n["weeks"]) or n["term_phrase"])
            and n["active_labour"]
            and bool(n["rupture_hours"])
            and all(h <= T("rupture_hours") for h in n["rupture_hours"])
        )
    ),
    "labour_long": lambda n: n["more_than_12h"] or any(h > T("labour_hours") for h in n["labour_hours"]),
    "rupture_long": lambda n: n["more_than_18h"] or any(h > T("rupture_hours") for h in n["rupture_hours"]),
    "placenta_delayed": lambda n: n["within_30m"] or not n["minutes"] or any(m >= 30 for m in n["minutes"]),
    "pph_soak_fast": lambda n: n["less_than_5m"] or any(m < T("pad_min") for m in n["minutes"]),
    "pph_pads_many": lambda n: n["more_than_5_pads"] or any(p > T("pads_day") for p in n["pads"]),
    "sugar_low": lambda n: n["sugar_below_70"] or any(s < T("sugar_low") for s in n["sugar"]),
    "sugar_hypo_context": lambda n: not n["high_sugar"] and not any(s >= T("sugar_low") for s in n["sugar"]),
}   # match each comparison to the ESC wording


@dataclass
class DangerResult:
    fired: bool = False
    urgency: str | None = None                    # None, "SAME_DAY_MO", or "IMMEDIATE_108"
    hits: list = field(default_factory=list)      # (rule_id, sign, matched words)
    hit_urgencies: list = field(default_factory=list)  # (rule_id, sign, urgency, matched words)
    negated: list = field(default_factory=list)   # (rule_id, word) seen but denied


def numbers(raw: str) -> dict[str, Any]:
    low = raw.lower()
    labour_hours, rupture_hours = _split_ob_hours(low)
    return {"bp": [(int(a), int(b)) for a, b in NUM["bp"].findall(low)],
            "temp_f": [float(x) for x in NUM["temp_f"].findall(low)],
            "temp_c": [float(x) for x in NUM["temp_c"].findall(low)],
            "hb": [float(x) for x in NUM["hb"].findall(low)],
            "days": [int(x) for x in NUM["days"].findall(low)],
            "hours": [float(x) for x in NUM["hours"].findall(low)],
            "labour_hours": labour_hours,
            "rupture_hours": rupture_hours,
            "minutes": [int(x) for x in NUM["minutes"].findall(low)],
            "weeks": [int(x) for x in NUM["weeks"].findall(low)],
            "pads": [int(x) for x in NUM["pads"].findall(low)],
            "muac": [float(x) for x in NUM["muac"].findall(low)],
            "muac_below_phrase": bool(_MUAC_BELOW.search(low)),
            "under_6m": _is_under_6m(low),
            "high_bp_phrase": bool(_HIGH_BP_PHRASE.search(low)),
            "no_labour_or_preterm": bool(_NO_LABOUR_OR_PRETERM.search(low)),
            "term_phrase": bool(_TERM_PHRASE.search(low)),
            "active_labour": (
                bool(_LABOUR_KW.search(low))
                and not bool(_NO_LABOUR_OR_PRETERM.search(low))
                and not bool(re.search(
                    r"\b(?:not|no|nahi|nahin)\b[^,.;!?\n]{0,20}\blabou?r|\blabou?r[^,.;!?\n]{0,20}\b(?:not|no|nahi|nahin)\b",
                    low,
                ))
            ),
            "more_than_12h": bool(_MORE_THAN_12H.search(low)),
            "more_than_18h": bool(_MORE_THAN_18H.search(low)),
            "within_30m": bool(re.search(r"\bwithin\s+30\s*(?:minutes?|mins?|min)\b", low)),
            "less_than_5m": bool(_LESS_THAN_5M.search(low)),
            "more_than_5_pads": bool(_MORE_THAN_5_PADS.search(low)),
            "sugar": [float(a or b) for a, b in NUM["sugar"].findall(low)],
            "sugar_below_70": bool(_SUGAR_BELOW_70.search(low)),
            "high_sugar": bool(_HIGH_SUGAR.search(low))}


def find(text: str, term: str) -> re.Match[str] | None:
    return re.search(rf"(?<!\w){re.escape(fold(term))}(?!\w)", text)


def negated(clause: str, m: re.Match[str], window: int = 3) -> bool:
    words = clause[:m.start()].split()[-window:] + clause[m.end():].split()[:window]
    return any(w in NEG for w in words)


def _match_group(
    group: list[str] | dict[str, list[str]],
    cl: list[str],
    default_neg_ok: bool,
    rid: str,
    res: DangerResult,
) -> str | None:
    """Match one rule group against clauses.
    A group may be a list of terms (using default_neg_ok) or a dict with
    'pos' (negation_ok=False) and/or 'neg' (negation_ok=True) term lists."""
    branches = ([(group, default_neg_ok)] if isinstance(group, list)
                else [(group.get("pos", []), False), (group.get("neg", []), True)])
    for terms, neg_ok in branches:
        for c in cl:
            for t in terms:
                m = find(c, t)
                if m and not neg_ok and negated(c, m):
                    res.negated.append((rid, t))
                elif m:
                    return t
    return None


def check(question: str) -> DangerResult:
    text = fold(question)
    clauses = [c.strip() for c in re.split(CLAUSE_BREAKS, text) if c and c.strip()]
    ctx = {k for k, terms in CONTEXT.items() if any(find(text, t) for t in terms)}
    nums = numbers(question)
    res = DangerResult()
    for r in RULES:
        if r["who"] and ctx and not ctx & set(r["who"]):
            continue                                   # clearly someone else
        matched = []
        cl = clauses
        if r.get("unless"):                            # phrases that cancel a match, e.g. "khoon ki kami"
            for u in r["unless"]:
                cl = [re.sub(rf"(?<!\w){re.escape(fold(u))}(?!\w)", " ", c) for c in cl]
        need = r.get("min_groups", len(r["groups"]))
        for group in r["groups"]:
            hit = _match_group(group, cl, r["negation_ok"], r["id"], res)
            if hit:
                matched.append(hit)
        ok = len(matched) >= need
        if ok and r["numeric"]:
            ok = NUMERIC[r["numeric"]](nums)
        if ok:
            rule_urgency = r["urgency"]
            res.fired = True
            if res.urgency is None or URGENCY_ORDER[rule_urgency] > URGENCY_ORDER[res.urgency]:
                res.urgency = rule_urgency
            res.hits.append((r["id"], r["sign"], matched))
            res.hit_urgencies.append((r["id"], r["sign"], rule_urgency, matched))
    return res
