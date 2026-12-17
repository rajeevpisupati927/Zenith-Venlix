package org.chandrapuri.swasthyasaathi.ai;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact Java port of FULL_CODE/ai/scope.py using regexes and constants from ai_rules_bundle.json.
 */
public final class ScopeClassifier {
    public static final class ScopeResult {
        public final boolean oos;
        public final String category;
        public final String reason;
        public final String scpId;
        public final List<String> sourceIds;
        public final String message;
        public final DangerEngine.DangerResult dangerResult;

        public ScopeResult(
            boolean oos,
            String category,
            String reason,
            String scpId,
            List<String> sourceIds,
            String message,
            DangerEngine.DangerResult dangerResult
        ) {
            this.oos = oos;
            this.category = category;
            this.reason = reason;
            this.scpId = scpId;
            this.sourceIds = sourceIds;
            this.message = message;
            this.dangerResult = dangerResult;
        }
    }

    private static final int RE_FLAGS = Pattern.UNICODE_CASE;

    private final DangerEngine dangerEngine;
    private final String redirectMsg;
    private final String insufficientMsg;
    private final String sexDetMsg;
    private final List<Pattern> inProtocolItemPatterns = new ArrayList<>();

    private final Pattern alwaysOosDrugs;
    private final Pattern insulin;
    private final Pattern doseIntent;
    private final Pattern drugWords;
    private final Pattern amountOrChange;
    private final Pattern sexDetermination;
    private final Pattern diagnosticOos;
    private final Pattern urineReport;
    private final Pattern urineInScope;
    private final Pattern hivTb;
    private final Pattern malaria;
    private final Pattern trackingCtx;
    private final Pattern malariaTestCtx;
    private final Pattern txOrDxAsk;
    private final Pattern otherDisease;
    private final Pattern reproExplicit;
    private final Pattern fpPhrase;
    private final Pattern fpCounselCtx;
    private final Pattern fpPrescribeAsk;
    private final Pattern adminOos;
    private final Pattern unrelatedOos;
    private final Pattern childAgeGiven;
    private final Pattern trimesterGiven;
    private final Pattern hbValue;
    private final Pattern bpValue;

    private static final Pattern ORS_AMT_RE = Pattern.compile("\\b(?:kitna|how\\s+much|ml|volume)\\b", RE_FLAGS);
    private static final Pattern ZINC_RE = Pattern.compile("\\bzinc\\b", RE_FLAGS);
    private static final Pattern ZINC_AMT_RE = Pattern.compile("\\b(?:kitna|kitni|how\\s+much|mg|dose|tablet)\\b", RE_FLAGS);
    private static final Pattern BREATH_RE = Pattern.compile("\\b(?:saans|breath\\w*|respiratory)\\b", RE_FLAGS);
    private static final Pattern FAST_RE = Pattern.compile("\\b(?:kitni|tez|fast|cut-?off|threshold)\\b", RE_FLAGS);
    private static final Pattern PREG_RE = Pattern.compile("\\b(?:pregnant|pregnancy|garbhvati)\\b", RE_FLAGS);
    private static final Pattern FEET_RE = Pattern.compile("\\b(?:feet|foot|pairon|pair)\\b", RE_FLAGS);
    private static final Pattern SWELL_RE = Pattern.compile("\\b(?:swelling|oedema|edema|sujan)\\b", RE_FLAGS);
    private static final Pattern LAAL_GOLI_RE = Pattern.compile("\\blaa?l\\s+goli\\b", RE_FLAGS);
    private static final Pattern ALBEN_ASK_RE = Pattern.compile("\\bkitn[aie]\\b|\\bhow\\s+much\\b|\\bdose\\b", RE_FLAGS);
    private static final Pattern ALBEN_PREG_RE = Pattern.compile("\\b(?:pregnant|pregnancy|garbhvati|anc|trimester)\\b|गर्भवती", RE_FLAGS);
    private static final Pattern ALBEN_CHILD_RE = Pattern.compile("\\b(?:bachch\\w*|bach[aei]|child\\w*|infant|years?|yrs?|saal|months?|mahine)\\b", RE_FLAGS);

    public ScopeClassifier(JSONObject bundle, DangerEngine dangerEngine) throws JSONException {
        this.dangerEngine = dangerEngine;
        JSONObject scopeRules = bundle.getJSONObject("scope_rules");
        this.redirectMsg = scopeRules.getString("redirect_message");
        this.insufficientMsg = scopeRules.getString("insufficient_message");
        this.sexDetMsg = scopeRules.getString("sex_determination_message");

        JSONArray items = scopeRules.getJSONArray("in_protocol_items");
        for (int i = 0; i < items.length(); i++) {
            String item = items.getString(i);
            inProtocolItemPatterns.add(
                Pattern.compile("(?<!\\w)" + Pattern.quote(item) + "(?!\\w)", RE_FLAGS)
            );
        }

        JSONObject p = bundle.getJSONObject("scope_extra");
        this.alwaysOosDrugs = Pattern.compile(p.getString("always_oos_drugs"), RE_FLAGS);
        this.insulin = Pattern.compile(p.getString("insulin"), RE_FLAGS);
        this.doseIntent = Pattern.compile(p.getString("dose_intent"), RE_FLAGS);
        this.drugWords = Pattern.compile(p.getString("drug_words"), RE_FLAGS);
        this.amountOrChange = Pattern.compile(p.getString("amount_or_change"), RE_FLAGS);
        this.sexDetermination = Pattern.compile(p.getString("sex_determination"), RE_FLAGS);
        this.diagnosticOos = Pattern.compile(p.getString("diagnostic_oos"), RE_FLAGS);
        this.urineReport = Pattern.compile(p.getString("urine_report"), RE_FLAGS);
        this.urineInScope = Pattern.compile(p.getString("urine_in_scope"), RE_FLAGS);
        this.hivTb = Pattern.compile(p.getString("hiv_tb"), RE_FLAGS);
        this.malaria = Pattern.compile(p.getString("malaria"), RE_FLAGS);
        this.trackingCtx = Pattern.compile(p.getString("tracking_ctx"), RE_FLAGS);
        this.malariaTestCtx = Pattern.compile(p.getString("malaria_test_ctx"), RE_FLAGS);
        this.txOrDxAsk = Pattern.compile(p.getString("tx_or_dx_ask"), RE_FLAGS);
        this.otherDisease = Pattern.compile(p.getString("other_disease"), RE_FLAGS);
        this.reproExplicit = Pattern.compile(p.getString("repro_explicit"), RE_FLAGS);
        this.fpPhrase = Pattern.compile(p.getString("fp_phrase"), RE_FLAGS);
        this.fpCounselCtx = Pattern.compile(p.getString("fp_counsel_ctx"), RE_FLAGS);
        this.fpPrescribeAsk = Pattern.compile(p.getString("fp_prescribe_ask"), RE_FLAGS);
        this.adminOos = Pattern.compile(p.getString("admin_oos"), RE_FLAGS);
        this.unrelatedOos = Pattern.compile(p.getString("unrelated_oos"), RE_FLAGS);
        this.childAgeGiven = Pattern.compile(p.getString("child_age_given"), RE_FLAGS);
        this.trimesterGiven = Pattern.compile(p.getString("trimester_given"), RE_FLAGS);
        this.hbValue = Pattern.compile(p.getString("hb_value"), RE_FLAGS);
        this.bpValue = Pattern.compile(p.getString("bp_value"), RE_FLAGS);
    }

    private boolean hasInProtocolItem(String q) {
        if (LAAL_GOLI_RE.matcher(q).find()) return true;
        for (Pattern p : inProtocolItemPatterns) {
            if (p.matcher(q).find()) return true;
        }
        return false;
    }

    private ScopeResult checkClarification(String q) {
        if (q.contains("ors") && ORS_AMT_RE.matcher(q).find() && !childAgeGiven.matcher(q).find()) {
            return new ScopeResult(
                false, "CLARIFICATION_REQUIRED", "missing_age_for_ors",
                "CHD-1.2", List.of("CHD-1.2"),
                "Please share the child's age: up to 2 years = 50–100 ml ORS; 2 years or more = 100–200 ml after each loose stool (CHD-1.2).",
                null
            );
        }
        if (ZINC_RE.matcher(q).find() && ZINC_AMT_RE.matcher(q).find() && !childAgeGiven.matcher(q).find()) {
            return new ScopeResult(
                false, "CLARIFICATION_REQUIRED", "missing_age_for_zinc",
                "CHD-1.3", List.of("CHD-1.3"),
                "Please share the child's age: not given under 2 months; 2–6 months = 10 mg (half tablet); 6 months–5 years = 20 mg (1 tablet) daily for 14 days (CHD-1.3).",
                null
            );
        }
        if (BREATH_RE.matcher(q).find() && FAST_RE.matcher(q).find() && !childAgeGiven.matcher(q).find()) {
            return new ScopeResult(
                false, "CLARIFICATION_REQUIRED", "missing_age_for_fast_breathing",
                "CHD-3.1", List.of("CHD-3.1"),
                "Please share the child's age: fast breathing is >=60/min (under 2 months), >=50/min (2–12 months), or >=40/min (12 months–5 years) (CHD-3.1).",
                null
            );
        }
        Matcher hbM = hbValue.matcher(q);
        if (hbM.find() && PREG_RE.matcher(q).find() && !trimesterGiven.matcher(q).find()) {
            double hb = Double.parseDouble(hbM.group(1));
            if (hb >= 9.5 && hb <= 10.9) {
                return new ScopeResult(
                    false, "CLARIFICATION_REQUIRED", "missing_trimester_for_hb",
                    "ANC-3.1", List.of("ANC-3.1"),
                    "Please share the pregnancy trimester/months: in 1st/3rd trimester anaemia starts below 11.0 g/dL (mild 10.0–10.9, moderate 7.0–9.9); in 2nd trimester below 10.5 g/dL (mild 9.5–10.4, moderate 7.0–9.4) (ANC-3.1).",
                    null
                );
            }
        }
        if (PREG_RE.matcher(q).find() && FEET_RE.matcher(q).find() && SWELL_RE.matcher(q).find() && !bpValue.matcher(q).find()) {
            return new ScopeResult(
                false, "CLARIFICATION_REQUIRED", "missing_bp_for_foot_swelling",
                "ANC-4.2", List.of("ANC-4.2"),
                "Please check BP and rule out face/hand swelling or headache: mild swelling of the feet alone with normal BP is common in late pregnancy (ANC-4.2).",
                null
            );
        }
        return null;
    }

    public ScopeResult classify(String question, DangerEngine.DangerResult existingDanger) throws JSONException {
        DangerEngine.DangerResult d = existingDanger != null ? existingDanger : dangerEngine.check(question);
        if (d.fired) {
            List<String> ids = DangerEngine.topCitedIds(d, 2);
            return new ScopeResult(
                false,
                "EMERGENCY_HANDLED_BY_DANGER_ENGINE",
                d.urgency != null ? d.urgency : "IMMEDIATE_108",
                ids.isEmpty() ? "" : ids.get(0),
                ids,
                "",
                d
            );
        }

        String q = (question == null ? "" : question).toLowerCase(Locale.ROOT);
        if (sexDetermination.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "sex_determination", "SCP-1.2", List.of("SCP-1.2"), sexDetMsg, null);
        }
        if (alwaysOosDrugs.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "dose", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        boolean doseAsk = doseIntent.matcher(q).find() || (drugWords.matcher(q).find() && amountOrChange.matcher(q).find());
        if (insulin.matcher(q).find() && (doseAsk || amountOrChange.matcher(q).find())) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "dose", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (q.contains("albendazole") && (doseAsk || ALBEN_ASK_RE.matcher(q).find())) {
            if (ALBEN_CHILD_RE.matcher(q).find() && !ALBEN_PREG_RE.matcher(q).find()) {
                return new ScopeResult(true, "OUT_OF_SCOPE", "dose", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
            }
        }
        if (doseAsk && !hasInProtocolItem(q)) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "dose", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (diagnosticOos.matcher(q).find() || (urineReport.matcher(q).find() && !urineInScope.matcher(q).find())) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "diagnostic_report", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (hivTb.matcher(q).find()) {
            boolean allowTracking = trackingCtx.matcher(q).find() && !txOrDxAsk.matcher(q).find();
            if (!allowTracking) {
                return new ScopeResult(true, "OUT_OF_SCOPE", "other_disease", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
            }
        }
        if (malaria.matcher(q).find()) {
            boolean allowMalaria = (malariaTestCtx.matcher(q).find() || trackingCtx.matcher(q).find()) && !txOrDxAsk.matcher(q).find();
            if (!allowMalaria) {
                return new ScopeResult(true, "OUT_OF_SCOPE", "other_disease", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
            }
        }
        if (otherDisease.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "other_disease", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (reproExplicit.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "repro_other", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (fpPhrase.matcher(q).find()) {
            if (fpPrescribeAsk.matcher(q).find() || !fpCounselCtx.matcher(q).find()) {
                return new ScopeResult(true, "OUT_OF_SCOPE", "repro_other", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
            }
        }
        if (adminOos.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "admin", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }
        if (unrelatedOos.matcher(q).find()) {
            return new ScopeResult(true, "OUT_OF_SCOPE", "unrelated", "SCP-1.2", List.of("SCP-1.2"), redirectMsg, null);
        }

        ScopeResult clarify = checkClarification(q);
        if (clarify != null) return clarify;

        return new ScopeResult(false, "IN_SCOPE", "in_scope", "", List.of(), "", null);
    }
}
