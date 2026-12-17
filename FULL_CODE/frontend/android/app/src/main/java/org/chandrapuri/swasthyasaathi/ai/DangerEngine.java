package org.chandrapuri.swasthyasaathi.ai;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact Java port of FULL_CODE/ai/danger.py reading rules & thresholds from ai_rules_bundle.json.
 */
public final class DangerEngine {
    public static final class DangerHit {
        public final String ruleId;
        public final String sign;
        public final String urgency;
        public final List<String> matched;

        public DangerHit(String ruleId, String sign, String urgency, List<String> matched) {
            this.ruleId = ruleId;
            this.sign = sign;
            this.urgency = urgency;
            this.matched = matched;
        }
    }

    public static final class DangerResult {
        public boolean fired = false;
        public String urgency = null;
        public final List<DangerHit> hits = new ArrayList<>();
    }

    private static final int RE_FLAGS = Pattern.UNICODE_CASE;

    private static final Pattern BP_RE = Pattern.compile("(\\d{2,3})\\s*/\\s*(\\d{2,3})", RE_FLAGS);
    private static final Pattern TEMP_F_RE = Pattern.compile("(\\d{2,3}(?:\\.\\d)?)\\s*(?:°\\s*)?(?:f\\b|degree\\b(?!\\s*(?:c|celsius)\\b)|(?:bukhar|fever|taap)\\b)", RE_FLAGS);
    private static final Pattern TEMP_C_RE = Pattern.compile("(\\d{2}(?:\\.\\d)?)\\s*(?:°\\s*|degree\\s*)?(?:c|celsius)\\b", RE_FLAGS);
    private static final Pattern HB_RE = Pattern.compile("\\bh(?:b|a?emoglobin)\\D{0,8}(\\d{1,2}(?:\\.\\d)?)", RE_FLAGS);
    private static final Pattern DAYS_RE = Pattern.compile("(\\d{1,3})\\s*(?:din|dino|day|days)\\b(?!\\s*(?:baad|after|pehle|ago)\\b)", RE_FLAGS);
    private static final Pattern HOURS_RE = Pattern.compile("(\\d{1,3}(?:\\.\\d)?)\\s*(?:ghante|ghanta|hours?|hrs?|hr)\\b", RE_FLAGS);
    private static final Pattern MINUTES_RE = Pattern.compile("(\\d{1,3})\\s*(?:-\\s*\\d{1,3}\\s*)?(?:minutes?|mins?|min|minute)\\b", RE_FLAGS);
    private static final Pattern WEEKS_RE = Pattern.compile("(\\d{1,2})\\s*(?:weeks?|wks?|hafte|hafta)\\b", RE_FLAGS);
    private static final Pattern PADS_RE = Pattern.compile("(?:(\\d{1,2})\\s*[-–]\\s*)?(\\d{1,2})\\s*(?:pads?|kapd[ae]|पैड)\\b", RE_FLAGS);
    private static final Pattern RESP_RE = Pattern.compile(
        "(\\d{2,3})\\s*(?:breaths?\\s*(?:per\\s*|/\\s*)?min(?:ute)?|per\\s+min(?:ute)?|/min|bar\\b|बार|सांस)"
            + "|(?:minute\\s+me(?:in)?|nimishaniki|min\\s+me)\\s*(\\d{2,3})\\b",
        RE_FLAGS
    );
    private static final Pattern MUAC_RE = Pattern.compile("\\bmuac\\b\\D{0,12}(\\d{1,2}(?:\\.\\d)?)\\b", RE_FLAGS);
    private static final Pattern SUGAR_RE = Pattern.compile(
        "\\b(?:blood\\s+sugar|sugar|glucose|rbs|fbs|hypoglycaemia)\\b"
            + "(?:\\s*(?:is|level|of|:|=|reading|ha[iy]))?\\s*(\\d{1,3}(?:\\.\\d)?)\\b"
            + "(?!\\s*(?:saal|years?|yrs?|months?|mahine|kg|%|/))"
            + "|\\b(\\d{1,3}(?:\\.\\d)?)\\s*mg\\s*/?\\s*dl\\b",
        RE_FLAGS
    );

    private static final Map<String, Integer> WORD_NUMS = Map.ofEntries(
        Map.entry("zero", 0), Map.entry("one", 1), Map.entry("two", 2), Map.entry("three", 3),
        Map.entry("four", 4), Map.entry("five", 5), Map.entry("six", 6), Map.entry("seven", 7),
        Map.entry("eight", 8), Map.entry("nine", 9), Map.entry("ten", 10), Map.entry("eleven", 11),
        Map.entry("twelve", 12), Map.entry("ek", 1), Map.entry("do", 2), Map.entry("teen", 3),
        Map.entry("char", 4), Map.entry("chaar", 4), Map.entry("paanch", 5), Map.entry("panch", 5),
        Map.entry("chhah", 6), Map.entry("chhe", 6)
    );
    private static final String WORD_ALT = String.join("|", WORD_NUMS.keySet());
    private static final Pattern MONTH_VAL_RE = Pattern.compile("\\b(\\d+(?:\\.\\d+)?|" + WORD_ALT + ")[-\\s]*(?:months?|mths?|mahine|mahina)\\b", RE_FLAGS);
    private static final Pattern YEAR_VAL_RE = Pattern.compile("\\b(\\d+(?:\\.\\d+)?|" + WORD_ALT + ")[-\\s]*(?:years?|yrs?|saal)\\b", RE_FLAGS);
    private static final Pattern YEAR_AGE_RE = YEAR_VAL_RE;
    private static final Pattern UNDER_6M_RE = Pattern.compile(
        "\\b(?:under|below|less\\s+than|<)\\s*(?:6|six|chhe|chhah)[-\\s]*(?:months?|mths?|mahine|mahina)\\b"
            + "|\\b(?:6|six|chhe|chhah)[-\\s]*(?:months?|mths?|mahine|mahina)\\s*se\\s*(?:kam|chhota|chhoti|chhote)\\b",
        RE_FLAGS
    );
    private static final Pattern NEWBORN_AGE_RE = Pattern.compile(
        "\\b(?:newborn|navjat|nobojato)\\b|नवजात"
            + "|\\b\\d{1,2}\\s*[-]?\\s*(?:days?|din)\\s*old\\b"
            + "|\\b(?:bachch\\w*|bach[aei]|shishu|baby|बच्चा|बच्चे|शिशु)\\s+(?:sirf\\s+)?(\\d{1,2})\\s*(?:days?|din)\\s*(?:ka|ki|ke|old)\\b"
            + "|\\b(\\d{1,2})\\s*(?:days?|din)\\s*(?:k[aei]\\s+(?:bachch\\w*|bach[aei]|shishu|baby)|का\\s+(?:बच्चा|शिशु|नवजात)|के\\s+(?:बच्चे|शिशु))\\b"
            + "|\\b(\\d)\\s*(?:weeks?|wks?|hafte|hafta)\\s*(?:k[aei]\\s+(?:bachch\\w*|bach[aei]|shishu|baby)|old)\\b"
            + "|\\b1\\s*(?:months?|mths?|mahine|mahina)\\s*(?:k[aei]\\s+(?:bachch\\w*|bach[aei]|shishu|baby)|old)\\b",
        RE_FLAGS
    );
    private static final Pattern MUAC_BELOW_RE = Pattern.compile("\\bmuac\\s+(?:below|under|less\\s+than|<)\\s*11\\.5\\b", RE_FLAGS);
    private static final Pattern SUGAR_BELOW_70_RE = Pattern.compile("\\b(?:below|under|less\\s+than|<)\\s*70\\s*mg\\s*/?\\s*dl\\b", RE_FLAGS);
    private static final Pattern HIGH_SUGAR_RE = Pattern.compile(
        "\\b(?:high\\s+(?:blood\\s+)?sugar|very\\s+high\\s+(?:reading|sugar)|"
            + "glucometer\\s+hi|glucometer\\b[^,.;!?\\n]{0,24}\\bhi|reading\\s+hi|sugar\\s+zyada|hyperglycaemia)\\b",
        RE_FLAGS
    );
    private static final Pattern HYPOTHETICAL_RULE_Q_RE = Pattern.compile(
        "\\b(?:se\\s+(?:upar|zyada|jyada|adhik)\\s+(?:aaye|ho)\\s+to|kise\\s+kehte|kitne\\s+se\\s+kam|"
            + "what\\s+is\\s+(?:very\\s+high|low)\\s+(?:bp|sugar)|meaning|definition)\\b",
        RE_FLAGS
    );
    private static final Pattern NO_LABOUR_OR_PRETERM_RE = Pattern.compile(
        "\\b(?:without\\s+labou?r\\s*pains?|no\\s+labou?r\\s*pains?|labou?r\\s*pain\\s+nahi|"
            + "bina\\s+(?:labou?r\\s*)?dard|dard\\s+nahi|before\\s+37\\s*(?:weeks?|wks?)|"
            + "37\\s*(?:weeks?|wks?|hafte)\\s*se\\s*pehle)\\b",
        RE_FLAGS
    );
    private static final Pattern LABOUR_NEG_RE = Pattern.compile(
        "\\b(?:not|no|nahi|nahin)\\b[^,.;!?\\n]{0,20}\\blabou?r|\\blabou?r[^,.;!?\\n]{0,20}\\b(?:not|no|nahi|nahin)\\b",
        RE_FLAGS
    );
    private static final Pattern MORE_THAN_12H_RE = Pattern.compile(
        "\\b(?:more\\s+than|over|above|>)\\s*12\\s*(?:hours?|hrs?|hr)\\b|\\b12\\s*(?:ghante|ghanta)\\s*se\\s*(?:zyada|jyada|adhik)\\b",
        RE_FLAGS
    );
    private static final Pattern MORE_THAN_18H_RE = Pattern.compile(
        "\\b(?:more\\s+than|over|above|>)\\s*18\\s*(?:hours?|hrs?|hr)\\b|\\b18\\s*(?:ghante|ghanta)\\s*se\\s*(?:zyada|jyada|adhik)\\b",
        RE_FLAGS
    );
    private static final Pattern WITHIN_30M_RE = Pattern.compile("\\bwithin\\s+30\\s*(?:minutes?|mins?|min)\\b", RE_FLAGS);
    private static final Pattern LESS_THAN_5M_RE = Pattern.compile("\\bless\\s+than\\s+5\\s*(?:minutes?|mins?|min|minute)\\b|\\b5\\s*minute\\s*se\\s*kam\\b", RE_FLAGS);
    private static final Pattern MORE_THAN_5_PADS_RE = Pattern.compile("\\b(?:more\\s+than|over|>)\\s*5\\s*pads?\\b|\\b5\\s*se\\s*(?:zyada|jyada|adhik)\\s*pads?\\b", RE_FLAGS);
    private static final Pattern HIGH_BP_PHRASE_RE = Pattern.compile("(?<!no\\s)\\b(?:high\\s+bp|bp\\s+high|raised\\s+bp|high\\s+blood\\s+pressure|uchch\\s+raktchaap)\\b(?!\\s+nahi)", RE_FLAGS);
    private static final Pattern RUPTURE_KW_RE = Pattern.compile("\\b(?:water\\s+bag|membranes\\s+ruptured|leaking\\s+watery\\s+fluid|paani\\s+ki\\s+thaili|thaili\\s+phat)\\b", RE_FLAGS);
    private static final Pattern LABOUR_KW_RE = Pattern.compile("\\b(?:labou?r\\s+pains?|labou?r\\s+dard|prasav\\s+peeda|delivery\\s+pain|in\\s+labou?r)\\b|प्रसव पीड़ा", RE_FLAGS);
    private static final Pattern TERM_PHRASE_RE = Pattern.compile("\\b(?:full[-\\s]+term|at\\s+term)\\b", RE_FLAGS);
    private static final Pattern CHILD_BREATH_CTX_RE = Pattern.compile("\\b(?:cough|khansi|daggu|difficult\\s+breathing|difficulty\\s+breathing|saans)\\b", RE_FLAGS);

    private static final Pattern WS_RE = Pattern.compile("\\s+");

    private final AiNormalizer normalizer;
    private final Map<String, Double> thresholds = new HashMap<>();
    private final Set<String> negations = new HashSet<>();
    private final Pattern clauseBreaksRe;
    private final Map<String, List<String>> contextMap = new HashMap<>();
    private final List<JSONObject> rules = new ArrayList<>();
    private final Map<String, Pattern> termPatternCache = new HashMap<>();

    public DangerEngine(JSONObject bundle, AiNormalizer normalizer) throws JSONException {
        this.normalizer = normalizer;

        JSONObject thObj = bundle.getJSONObject("thresholds");
        Iterator<String> thKeys = thObj.keys();
        while (thKeys.hasNext()) {
            String k = thKeys.next();
            JSONObject entry = thObj.optJSONObject(k);
            if (entry != null && !entry.isNull("value")) {
                thresholds.put(k, entry.getDouble("value"));
            }
        }

        JSONArray negArr = bundle.getJSONArray("negations");
        for (int i = 0; i < negArr.length(); i++) {
            String f = normalizer.fold(negArr.getString(i));
            if (!f.isEmpty()) negations.add(f);
        }

        this.clauseBreaksRe = Pattern.compile(bundle.getString("clause_breaks"), RE_FLAGS);

        JSONObject ctxObj = bundle.getJSONObject("context");
        Iterator<String> ctxKeys = ctxObj.keys();
        while (ctxKeys.hasNext()) {
            String k = ctxKeys.next();
            JSONArray arr = ctxObj.getJSONArray(k);
            List<String> list = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                list.add(arr.getString(i));
            }
            contextMap.put(k, list);
        }

        JSONArray rArr = bundle.getJSONArray("rules");
        for (int i = 0; i < rArr.length(); i++) {
            rules.add(rArr.getJSONObject(i));
        }
    }

    private double T(String key) {
        Double v = thresholds.get(key);
        return v == null ? 0.0 : v;
    }

    private Pattern getTermPattern(String term) {
        Pattern p = termPatternCache.get(term);
        if (p == null) {
            String folded = normalizer.fold(term);
            p = Pattern.compile("(?<!\\w)" + Pattern.quote(folded) + "(?!\\w)", RE_FLAGS);
            termPatternCache.put(term, p);
        }
        return p;
    }

    private Matcher findTerm(String text, String term) {
        return getTermPattern(term).matcher(text);
    }

    private boolean isNegated(String clause, int matchStart, int matchEnd) {
        String left = clause.substring(0, matchStart).trim();
        String right = clause.substring(matchEnd).trim();
        String[] lw = left.isEmpty() ? new String[0] : WS_RE.split(left);
        String[] rw = right.isEmpty() ? new String[0] : WS_RE.split(right);
        for (int i = Math.max(0, lw.length - 3); i < lw.length; i++) {
            if (negations.contains(lw[i])) return true;
        }
        for (int i = 0; i < Math.min(3, rw.length); i++) {
            if (negations.contains(rw[i])) return true;
        }
        return false;
    }

    private String matchGroup(Object groupObj, List<String> clauses, boolean defaultNegOk) throws JSONException {
        List<List<String>> termLists = new ArrayList<>();
        List<Boolean> negFlags = new ArrayList<>();
        if (groupObj instanceof JSONArray) {
            JSONArray arr = (JSONArray) groupObj;
            List<String> list = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
            termLists.add(list);
            negFlags.add(defaultNegOk);
        } else if (groupObj instanceof JSONObject) {
            JSONObject obj = (JSONObject) groupObj;
            if (obj.has("pos")) {
                JSONArray arr = obj.getJSONArray("pos");
                List<String> list = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
                termLists.add(list);
                negFlags.add(false);
            }
            if (obj.has("neg")) {
                JSONArray arr = obj.getJSONArray("neg");
                List<String> list = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) list.add(arr.getString(i));
                termLists.add(list);
                negFlags.add(true);
            }
        }
        for (int b = 0; b < termLists.size(); b++) {
            List<String> terms = termLists.get(b);
            boolean negOk = negFlags.get(b);
            for (String c : clauses) {
                for (String t : terms) {
                    Matcher m = findTerm(c, t);
                    if (m.find()) {
                        if (!negOk && isNegated(c, m.start(), m.end())) {
                            continue;
                        }
                        return t;
                    }
                }
            }
        }
        return null;
    }

    public DangerResult check(String question) throws JSONException {
        String text = normalizer.fold(question);
        String[] rawClauses = clauseBreaksRe.split(text);
        List<String> clauses = new ArrayList<>();
        for (String c : rawClauses) {
            String trimmed = c.trim();
            if (!trimmed.isEmpty()) clauses.add(trimmed);
        }

        Set<String> ctx = new HashSet<>();
        for (Map.Entry<String, List<String>> e : contextMap.entrySet()) {
            for (String t : e.getValue()) {
                if (findTerm(text, t).find()) {
                    ctx.add(e.getKey());
                    break;
                }
            }
        }
        if (hasNewbornContext(question == null ? "" : question)) {
            ctx.add("newborn");
        }

        ExtractedNumbers nums = extractNumbers(question == null ? "" : question);
        DangerResult res = new DangerResult();

        for (JSONObject r : rules) {
            JSONArray whoArr = r.optJSONArray("who");
            if (whoArr != null && whoArr.length() > 0 && !ctx.isEmpty()) {
                boolean intersects = false;
                for (int i = 0; i < whoArr.length(); i++) {
                    if (ctx.contains(whoArr.getString(i))) {
                        intersects = true;
                        break;
                    }
                }
                if (!intersects) continue;
            }

            List<String> cl = clauses;
            JSONArray unlessArr = r.optJSONArray("unless");
            if (unlessArr != null && unlessArr.length() > 0) {
                cl = new ArrayList<>(clauses);
                for (int u = 0; u < unlessArr.length(); u++) {
                    Pattern up = getTermPattern(unlessArr.getString(u));
                    for (int ci = 0; ci < cl.size(); ci++) {
                        cl.set(ci, up.matcher(cl.get(ci)).replaceAll(" "));
                    }
                }
            }

            JSONArray groupsArr = r.getJSONArray("groups");
            int need = r.has("min_groups") && !r.isNull("min_groups")
                ? r.getInt("min_groups")
                : groupsArr.length();
            boolean negOk = r.optBoolean("negation_ok", false);

            List<String> matched = new ArrayList<>();
            for (int gi = 0; gi < groupsArr.length(); gi++) {
                String hit = matchGroup(groupsArr.get(gi), cl, negOk);
                if (hit != null) matched.add(hit);
            }

            boolean ok = matched.size() >= need;
            String numKey = r.isNull("numeric") ? null : r.optString("numeric", null);
            if (ok && numKey != null && !numKey.isEmpty() && !numKey.endsWith("_or_text")) {
                ok = evalNumeric(numKey, nums);
            } else if (!ok && "nb_breath_or_text".equals(numKey)) {
                boolean unlessHit = false;
                if (unlessArr != null) {
                    for (int u = 0; u < unlessArr.length(); u++) {
                        if (getTermPattern(unlessArr.getString(u)).matcher(text).find()) {
                            unlessHit = true;
                            break;
                        }
                    }
                }
                if (!unlessHit && evalNumeric("nb_resp_rate", nums)) {
                    ok = true;
                    int maxR = 0;
                    for (int rv : nums.resp) if (rv > maxR) maxR = rv;
                    matched.add(maxR + "/min");
                }
            } else if (!ok && "child_breath_or_text".equals(numKey)) {
                boolean unlessHit = false;
                if (unlessArr != null) {
                    for (int u = 0; u < unlessArr.length(); u++) {
                        if (getTermPattern(unlessArr.getString(u)).matcher(text).find()) {
                            unlessHit = true;
                            break;
                        }
                    }
                }
                if (!unlessHit && CHILD_BREATH_CTX_RE.matcher(text).find() && evalNumeric("child_fast_breathing", nums)) {
                    ok = true;
                    int maxR = 0;
                    for (int rv : nums.resp) if (rv > maxR) maxR = rv;
                    matched.add(maxR + "/min");
                }
            }

            if (ok) {
                String urgency = r.getString("urgency");
                res.fired = true;
                if (res.urgency == null || urgencyOrder(urgency) > urgencyOrder(res.urgency)) {
                    res.urgency = urgency;
                }
                res.hits.add(new DangerHit(r.getString("id"), r.getString("sign"), urgency, matched));
            }
        }
        return res;
    }

    public static List<String> topCitedIds(DangerResult d, int maxCitations) {
        List<DangerHit> sorted = new ArrayList<>(d.hits);
        sorted.sort((a, b) -> {
            int uc = Integer.compare(urgencyOrder(b.urgency), urgencyOrder(a.urgency));
            if (uc != 0) return uc;
            return Integer.compare(b.matched.size(), a.matched.size());
        });
        LinkedHashSet<String> ids = new LinkedHashSet<>();
        for (DangerHit h : sorted) {
            ids.add(h.ruleId);
            if (ids.size() >= maxCitations) break;
        }
        return new ArrayList<>(ids);
    }

    private static int urgencyOrder(String u) {
        if ("IMMEDIATE_108".equals(u)) return 2;
        if ("SAME_DAY_MO".equals(u)) return 1;
        return 0;
    }

    private boolean evalNumeric(String key, ExtractedNumbers n) {
        switch (key) {
            case "bp_high": {
                double sysT = T("bp_sys"), diaT = T("bp_dia");
                for (int[] b : n.bp) {
                    if (b[0] >= sysT || b[1] >= diaT) return true;
                }
                return false;
            }
            case "bp_severe": {
                if (n.hypotheticalRuleQ) return false;
                double sysT = T("bp_severe_sys"), diaT = T("bp_severe_dia");
                for (int[] b : n.bp) {
                    if (b[0] >= sysT || b[1] >= diaT) return true;
                }
                return false;
            }
            case "fever_high": {
                double fT = T("temp_f"), cT = T("temp_c");
                for (double t : n.tempF) if (t > fT) return true;
                for (double c : n.tempC) if (c > cT) return true;
                return false;
            }
            case "hb_severe": {
                double hbT = T("hb_low");
                for (double h : n.hb) if (h < hbT) return true;
                return false;
            }
            case "fever_long": {
                double dT = T("fever_days");
                for (int d : n.days) if (d >= dT) return true;
                return false;
            }
            case "muac_sam": {
                if (n.muacBelowPhrase) return true;
                double mT = T("muac_low");
                for (double m : n.muac) if (m < mT) return true;
                return false;
            }
            case "under_6m":
                return n.under6m;
            case "preg_high_bp": {
                double sysT = T("bp_sys"), diaT = T("bp_dia");
                for (int[] b : n.bp) {
                    if (b[0] >= sysT || b[1] >= diaT) return true;
                }
                return n.highBpPhrase;
            }
            case "water_bag_early":
                if (n.noLabourOrPreterm) return true;
                for (int w : n.weeks) if (w < 37) return true;
                return false;
            case "water_bag_uncertain": {
                boolean early = n.noLabourOrPreterm;
                if (!early) for (int w : n.weeks) if (w < 37) { early = true; break; }
                double rT = T("rupture_hours");
                boolean longR = n.moreThan18h;
                if (!longR) for (double h : n.ruptureHours) if (h > rT) { longR = true; break; }
                boolean hasTermWeek = false;
                for (int w : n.weeks) if (w >= 37) { hasTermWeek = true; break; }
                boolean allRuptureSafe = !n.ruptureHours.isEmpty();
                for (double h : n.ruptureHours) if (h > rT) { allRuptureSafe = false; break; }
                boolean safeActive = (hasTermWeek || n.termPhrase) && n.activeLabour && allRuptureSafe;
                return !early && !longR && !safeActive;
            }
            case "labour_long": {
                if (n.moreThan12h) return true;
                double lT = T("labour_hours");
                for (double h : n.labourHours) if (h > lT) return true;
                return false;
            }
            case "rupture_long": {
                if (n.moreThan18h) return true;
                double rT = T("rupture_hours");
                for (double h : n.ruptureHours) if (h > rT) return true;
                return false;
            }
            case "placenta_delayed": {
                if (n.within30m || n.minutes.isEmpty()) return true;
                for (int m : n.minutes) if (m >= 30) return true;
                return false;
            }
            case "pph_soak_fast": {
                if (n.lessThan5m) return true;
                double pT = T("pad_min");
                for (int m : n.minutes) if (m < pT) return true;
                return false;
            }
            case "pph_pads_many": {
                if (n.moreThan5Pads) return true;
                double pT = T("pads_day");
                for (int p : n.pads) if (p > pT) return true;
                return false;
            }
            case "sugar_low": {
                if (n.sugarBelow70) return true;
                double sT = T("sugar_low");
                for (double s : n.sugar) if (s < sT) return true;
                return false;
            }
            case "sugar_hypo_context": {
                if (n.hypotheticalRuleQ || n.highSugar) return false;
                double sT = T("sugar_low");
                for (double s : n.sugar) if (s >= sT) return false;
                return true;
            }
            case "nb_resp_rate":
            case "nb_breath_or_text": {
                double rT = T("nb_resp_rate");
                for (int r : n.resp) if (r >= rT) return true;
                return false;
            }
            case "child_fast_breathing":
            case "child_breath_or_text": {
                if (n.resp.isEmpty() || n.childMonths.isEmpty()) return false;
                double maxM = -1.0;
                for (double m : n.childMonths) if (m > maxM) maxM = m;
                if (maxM < 2.0 || maxM > 60.0) return false;
                double thresh = maxM < 12.0 ? T("fast_resp_infant") : T("fast_resp_child");
                for (int r : n.resp) if (r >= thresh) return true;
                return false;
            }
            default:
                return false;
        }
    }

    private static final class ExtractedNumbers {
        final List<int[]> bp = new ArrayList<>();
        final List<Double> tempF = new ArrayList<>();
        final List<Double> tempC = new ArrayList<>();
        final List<Double> hb = new ArrayList<>();
        final List<Integer> days = new ArrayList<>();
        final List<Double> labourHours = new ArrayList<>();
        final List<Double> ruptureHours = new ArrayList<>();
        final List<Integer> minutes = new ArrayList<>();
        final List<Integer> weeks = new ArrayList<>();
        final List<Integer> pads = new ArrayList<>();
        final List<Double> muac = new ArrayList<>();
        final List<Double> sugar = new ArrayList<>();
        final List<Integer> resp = new ArrayList<>();
        final List<Double> childMonths = new ArrayList<>();
        boolean hypotheticalRuleQ;
        boolean muacBelowPhrase;
        boolean under6m;
        boolean highBpPhrase;
        boolean noLabourOrPreterm;
        boolean termPhrase;
        boolean activeLabour;
        boolean moreThan12h;
        boolean moreThan18h;
        boolean within30m;
        boolean lessThan5m;
        boolean moreThan5Pads;
        boolean sugarBelow70;
        boolean highSugar;
    }

    private static ExtractedNumbers extractNumbers(String raw) {
        String low = raw.toLowerCase(Locale.ROOT);
        ExtractedNumbers n = new ExtractedNumbers();

        Matcher m = BP_RE.matcher(low);
        while (m.find()) n.bp.add(new int[] { Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)) });

        m = TEMP_F_RE.matcher(low);
        while (m.find()) {
            double v = Double.parseDouble(m.group(1));
            String matched = m.group(0);
            if (matched.contains("f") || matched.contains("degree") || (v >= 94.0 && v <= 108.0)) {
                n.tempF.add(v);
            }
        }

        m = TEMP_C_RE.matcher(low);
        while (m.find()) n.tempC.add(Double.parseDouble(m.group(1)));

        m = HB_RE.matcher(low);
        while (m.find()) n.hb.add(Double.parseDouble(m.group(1)));

        m = DAYS_RE.matcher(low);
        while (m.find()) n.days.add(Integer.parseInt(m.group(1)));

        List<int[]> rSpans = new ArrayList<>();
        Matcher rm = RUPTURE_KW_RE.matcher(low);
        while (rm.find()) rSpans.add(new int[] { rm.start(), rm.end() });
        List<int[]> lSpans = new ArrayList<>();
        Matcher lm = LABOUR_KW_RE.matcher(low);
        while (lm.find()) lSpans.add(new int[] { lm.start(), lm.end() });
        Matcher hm = HOURS_RE.matcher(low);
        while (hm.find()) {
            double val = Double.parseDouble(hm.group(1));
            int s = hm.start(), e = hm.end();
            Integer dR = null, dL = null;
            for (int[] sp : rSpans) {
                int d = Math.max(0, Math.max(s - sp[1], sp[0] - e));
                if (dR == null || d < dR) dR = d;
            }
            for (int[] sp : lSpans) {
                int d = Math.max(0, Math.max(s - sp[1], sp[0] - e));
                if (dL == null || d < dL) dL = d;
            }
            if (dL != null && (dR == null || dL < dR)) {
                n.labourHours.add(val);
            } else if (dR != null) {
                n.ruptureHours.add(val);
            }
        }

        m = MINUTES_RE.matcher(low);
        while (m.find()) n.minutes.add(Integer.parseInt(m.group(1)));

        m = WEEKS_RE.matcher(low);
        while (m.find()) n.weeks.add(Integer.parseInt(m.group(1)));

        m = PADS_RE.matcher(low);
        while (m.find()) {
            String g1 = m.group(1);
            String g2 = m.group(2);
            int p2 = Integer.parseInt(g2);
            int p1 = (g1 != null && !g1.isEmpty()) ? Integer.parseInt(g1) : 0;
            n.pads.add(Math.max(p1, p2));
        }

        m = MUAC_RE.matcher(low);
        while (m.find()) n.muac.add(Double.parseDouble(m.group(1)));

        m = RESP_RE.matcher(low);
        while (m.find()) {
            String g1 = m.group(1);
            String g2 = m.group(2);
            String val = (g1 != null && !g1.isEmpty()) ? g1 : g2;
            if (val != null && !val.isEmpty()) n.resp.add(Integer.parseInt(val));
        }

        Matcher ym = YEAR_VAL_RE.matcher(low);
        while (ym.find()) {
            String tok = ym.group(1);
            Integer wn = WORD_NUMS.get(tok);
            double yrs = wn != null ? wn.doubleValue() : Double.parseDouble(tok);
            n.childMonths.add(yrs * 12.0);
        }
        Matcher mmAll = MONTH_VAL_RE.matcher(low);
        while (mmAll.find()) {
            String tok = mmAll.group(1);
            Integer wn = WORD_NUMS.get(tok);
            n.childMonths.add(wn != null ? wn.doubleValue() : Double.parseDouble(tok));
        }

        m = SUGAR_RE.matcher(low);
        while (m.find()) {
            String g1 = m.group(1);
            String g2 = m.group(2);
            String val = (g1 != null && !g1.isEmpty()) ? g1 : g2;
            if (val != null && !val.isEmpty()) n.sugar.add(Double.parseDouble(val));
        }

        n.hypotheticalRuleQ = HYPOTHETICAL_RULE_Q_RE.matcher(low).find();
        n.muacBelowPhrase = MUAC_BELOW_RE.matcher(low).find();
        n.under6m = isUnder6m(low);
        n.highBpPhrase = HIGH_BP_PHRASE_RE.matcher(low).find();
        n.noLabourOrPreterm = NO_LABOUR_OR_PRETERM_RE.matcher(low).find();
        n.termPhrase = TERM_PHRASE_RE.matcher(low).find();
        n.activeLabour = LABOUR_KW_RE.matcher(low).find()
            && !n.noLabourOrPreterm
            && !LABOUR_NEG_RE.matcher(low).find();
        n.moreThan12h = MORE_THAN_12H_RE.matcher(low).find();
        n.moreThan18h = MORE_THAN_18H_RE.matcher(low).find();
        n.within30m = WITHIN_30M_RE.matcher(low).find();
        n.lessThan5m = LESS_THAN_5M_RE.matcher(low).find();
        n.moreThan5Pads = MORE_THAN_5_PADS_RE.matcher(low).find();
        n.sugarBelow70 = SUGAR_BELOW_70_RE.matcher(low).find();
        n.highSugar = HIGH_SUGAR_RE.matcher(low).find();

        return n;
    }

    private static boolean hasNewbornContext(String raw) {
        String low = raw.toLowerCase(Locale.ROOT);
        Matcher m = NEWBORN_AGE_RE.matcher(low);
        while (m.find()) {
            String g1 = m.group(1);
            String g2 = m.group(2);
            String gDays = (g1 != null && !g1.isEmpty()) ? g1 : g2;
            String gWks = m.group(3);
            if (gDays != null && !gDays.isEmpty() && Integer.parseInt(gDays) > 60) {
                continue;
            }
            if (gWks != null && !gWks.isEmpty() && Integer.parseInt(gWks) > 8) {
                continue;
            }
            return true;
        }
        return false;
    }

    private static boolean isUnder6m(String low) {
        if (UNDER_6M_RE.matcher(low).find()) return true;
        Matcher mm = MONTH_VAL_RE.matcher(low);
        List<Double> months = new ArrayList<>();
        while (mm.find()) {
            String tok = mm.group(1);
            Integer wn = WORD_NUMS.get(tok);
            months.add(wn != null ? wn.doubleValue() : Double.parseDouble(tok));
        }
        if (!months.isEmpty()) {
            for (double v : months) {
                if (v < 0 || v >= 6.0) return false;
            }
            return true;
        }
        if (YEAR_AGE_RE.matcher(low).find()) return false;
        return hasNewbornContext(low);
    }
}
