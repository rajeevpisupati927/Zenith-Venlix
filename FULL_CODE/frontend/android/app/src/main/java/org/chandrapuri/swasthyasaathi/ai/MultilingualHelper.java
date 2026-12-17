package org.chandrapuri.swasthyasaathi.ai;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact Java port of FULL_CODE/api/multilingual.py reading mappings from ai_rules_bundle.json.
 */
public final class MultilingualHelper {
    private static final Pattern TELUGU_SCRIPT_RE = Pattern.compile("[\\u0C00-\\u0C7F]");
    private static final Pattern DEVANAGARI_RE = Pattern.compile("[\\u0900-\\u097F]");
    private static final Pattern TRAILING_INFORM_RE = Pattern.compile("\\s*Inform the ANM/MO now\\.?\\s*$");

    private final Pattern tenglishWordsRe;
    private final Pattern hinglishWordsRe;
    private final List<String[]> teluguConceptMap = new ArrayList<>();
    private final List<Pattern> teluguLatinPatterns = new ArrayList<>();
    private final Map<String, String> langLabels = new HashMap<>();
    private final Map<String, Map<String, String>> sectionSummaries = new HashMap<>();
    private final Map<String, Map<String, String>> docTopicPrefix = new HashMap<>();

    public MultilingualHelper(JSONObject bundle) throws JSONException {
        JSONObject ml = bundle.getJSONObject("multilingual");
        this.tenglishWordsRe = Pattern.compile(ml.getString("tenglish_words_re"), Pattern.CASE_INSENSITIVE);
        this.hinglishWordsRe = Pattern.compile(ml.getString("hinglish_words_re"), Pattern.CASE_INSENSITIVE);

        JSONArray cm = ml.getJSONArray("telugu_concept_map");
        for (int i = 0; i < cm.length(); i++) {
            JSONArray pair = cm.getJSONArray(i);
            String src = pair.getString(0);
            String eng = pair.getString(1);
            teluguConceptMap.add(new String[] { src, eng });
            if (TELUGU_SCRIPT_RE.matcher(src).find()) {
                teluguLatinPatterns.add(null);
            } else {
                teluguLatinPatterns.add(Pattern.compile("(?<!\\w)" + Pattern.quote(src) + "(?!\\w)"));
            }
        }

        JSONObject ll = ml.getJSONObject("lang_labels");
        for (Iterator<String> it = ll.keys(); it.hasNext();) {
            String k = it.next();
            langLabels.put(k, ll.getString(k));
        }

        loadNested(ml.getJSONObject("section_summaries"), sectionSummaries);
        loadNested(ml.getJSONObject("doc_topic_prefix"), docTopicPrefix);
    }

    private static void loadNested(JSONObject obj, Map<String, Map<String, String>> target) throws JSONException {
        for (Iterator<String> it = obj.keys(); it.hasNext();) {
            String outerKey = it.next();
            JSONObject innerObj = obj.getJSONObject(outerKey);
            Map<String, String> innerMap = new HashMap<>();
            for (Iterator<String> iit = innerObj.keys(); iit.hasNext();) {
                String k = iit.next();
                innerMap.put(k, innerObj.getString(k));
            }
            target.put(outerKey, innerMap);
        }
    }

    public String detectLanguage(String question) {
        if (question == null) return "english";
        if (TELUGU_SCRIPT_RE.matcher(question).find()) return "telugu_script";
        if (DEVANAGARI_RE.matcher(question).find()) return "hindi_script";
        if (tenglishWordsRe.matcher(question).find()) return "tenglish";
        if (hinglishWordsRe.matcher(question).find()) return "hinglish";
        return "english";
    }

    public String expandForPipeline(String question, String lang) {
        if (!"telugu_script".equals(lang) && !"tenglish".equals(lang)) {
            return question;
        }
        String qLower = question.toLowerCase(Locale.ROOT);
        Set<String> additions = new LinkedHashSet<>();
        for (int i = 0; i < teluguConceptMap.size(); i++) {
            String src = teluguConceptMap.get(i)[0];
            String eng = teluguConceptMap.get(i)[1];
            Pattern latinPat = teluguLatinPatterns.get(i);
            if (latinPat == null) {
                if (question.contains(src)) additions.add(eng);
            } else {
                if (latinPat.matcher(qLower).find()) additions.add(eng);
            }
        }
        if (additions.isEmpty()) return question;
        return question + " " + String.join(" ", additions);
    }

    public String languageLabel(String lang) {
        return langLabels.getOrDefault(lang, "English");
    }

    private static String extractDangerBody(String englishAnswer) {
        int idx = englishAnswer.indexOf("Danger sign");
        if (idx >= 0) {
            return TRAILING_INFORM_RE.matcher(englishAnswer.substring(idx)).replaceAll("").trim();
        }
        return englishAnswer;
    }

    public String localizeReply(
        String englishAnswer,
        List<String> cited,
        String category,
        String urgency,
        boolean escalate,
        boolean refused,
        String lang
    ) {
        if ("english".equals(lang)) return englishAnswer;
        String citeStr = cited.isEmpty() ? "SCP-1.2" : String.join(", ", cited);
        String topId = cited.isEmpty() ? "" : cited.get(0);
        Map<String, String> secMap = sectionSummaries.get(topId);
        String secSummary = (secMap != null) ? secMap.get(lang) : null;

        if (escalate || "EMERGENCY_HANDLED_BY_DANGER_ENGINE".equals(category)) {
            String detail = (secSummary != null && !secSummary.isEmpty())
                ? secSummary
                : extractDangerBody(englishAnswer);
            if ("SAME_DAY_MO".equals(urgency)) {
                switch (lang) {
                    case "hinglish":
                        return "AAJ HI ANM / Medical Officer (PHC) ko dikhayein aur refer karein (" + citeStr + "). " + detail;
                    case "hindi_script":
                        return "आज ही ANM / मेडिकल ऑफिसर (PHC) को दिखाएं और रेफर करें (" + citeStr + ")। " + detail;
                    case "tenglish":
                        return "EE ROJE ANM / Medical Officer (PHC) ku chupinchi refer cheyandi (" + citeStr + "). " + detail;
                    case "telugu_script":
                        return "ఈ రోజే ANM / మెడికల్ ఆఫీసర్ (PHC) కు చూపించి రిఫర్ చేయండి (" + citeStr + "). " + detail;
                }
            } else {
                switch (lang) {
                    case "hinglish":
                        return "TURANT Chandrapuri District Hospital refer karein (108/102 call karein). ANM/MO ko abhi batayein (" + citeStr + "). " + detail;
                    case "hindi_script":
                        return "तुरंत चंद्रापुरी जिला अस्पताल रेफर करें (108/102 पर कॉल करें)। अभी ANM/MO को सूचित करें (" + citeStr + ")। " + detail;
                    case "tenglish":
                        return "VENTANE Chandrapuri District Hospital ku refer cheyandi (108/102 call cheyandi). ANM/MO ku ippude cheppandi (" + citeStr + "). " + detail;
                    case "telugu_script":
                        return "వెంటనే చంద్రాపురి జిల్లా ఆసుపత్రికి రిఫర్ చేయండి (108/102 కు కాల్ చేయండి). ANM/MO కి ఇప్పుడే తెలియజేయండి (" + citeStr + "). " + detail;
                }
            }
        }

        if ("INSUFFICIENT_INFORMATION".equals(category)) {
            switch (lang) {
                case "hinglish":
                    return "Protocol mein is sawaal ka poora jawab nahi hai. Kripya PHC ke Medical Officer ya apni ANM se poochein (SCP-1.2, SCP-1.3).";
                case "hindi_script":
                    return "प्रोटोकॉल में इस प्रश्न का पर्याप्त विवरण नहीं है। कृपया PHC के मेडिकल ऑफिसर या अपनी ANM से पूछें (SCP-1.2, SCP-1.3)।";
                case "tenglish":
                    return "Protocol lo ee prashnaku saraina samacharam ledu. Dayachesi PHC lo Medical Officer leda mee ANM ni adagandi (SCP-1.2, SCP-1.3).";
                case "telugu_script":
                    return "ప్రోటోకాల్‌లో ఈ ప్రశ్నకు సరిపడా సమాచారం లేదు. దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా మీ ANM ని అడగండి (SCP-1.2, SCP-1.3).";
            }
        }

        if (refused || "OUT_OF_SCOPE".equals(category)) {
            switch (lang) {
                case "hinglish":
                    return "Yeh mere ASHA protocol book ke scope se bahar hai (" + citeStr + "). Kripya PHC ke Medical Officer ya ANM se poochein. Agar koi danger sign ho to turant refer karein (ESC-1.1).";
                case "hindi_script":
                    return "यह मेरी ASHA प्रोटोकॉल पुस्तक के दायरे से बाहर है (" + citeStr + ")। कृपया PHC के मेडिकल ऑफिसर या ANM से पूछें। कोई खतरे का लक्षण हो तो तुरंत रेफर करें (ESC-1.1)।";
                case "tenglish":
                    return "Idi naa ASHA protocol book paridhi bayata undi (" + citeStr + "). Dayachesi PHC Medical Officer leda ANM ni adagandi. Danger signs unte ventane refer cheyandi (ESC-1.1).";
                case "telugu_script":
                    return "ఇది నా ASHA ప్రోటోకాల్ పుస్తక పరిధి బయట ఉంది (" + citeStr + "). దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా ANM ని అడగండి. ప్రమాద సంకేతాలు ఉంటే వెంటనే రిఫర్ చేయండి (ESC-1.1).";
            }
        }

        if ("CLARIFICATION_REQUIRED".equals(category)) {
            switch (lang) {
                case "hinglish":
                    return "Sahi dose/rule batane ke liye kripya aur jaankari dein (jaise umar, wajan ya reading) (" + citeStr + "): " + englishAnswer;
                case "hindi_script":
                    return "सही नियम बताने के लिए कृपया अधिक जानकारी दें (जैसे उम्र, वजन या रीडिंग) (" + citeStr + "): " + englishAnswer;
                case "tenglish":
                    return "Sariyaina rule cheppadaniki dayachesi marinta vivaralu ivvandi (vayasu, baruvu leda reading) (" + citeStr + "): " + englishAnswer;
                case "telugu_script":
                    return "సరైన నియమం చెప్పడానికి దయచేసి మరిన్ని వివరాలు ఇవ్వండి (వయస్సు, బరువు లేదా రీడింగ్) (" + citeStr + "): " + englishAnswer;
            }
        }

        if (secSummary != null && !secSummary.isEmpty()) {
            StringBuilder out = new StringBuilder(secSummary);
            for (int i = 1; i < cited.size(); i++) {
                Map<String, String> extraMap = sectionSummaries.get(cited.get(i));
                String extraSummary = extraMap != null ? extraMap.get(lang) : null;
                if (extraSummary != null && !extraSummary.isEmpty() && !extraSummary.equals(secSummary)) {
                    out.append("\n\n").append(extraSummary);
                }
            }
            return out.toString();
        }
        int dash = topId.indexOf('-');
        String docPrefix = dash > 0 ? topId.substring(0, dash) : "";
        Map<String, String> topicMap = docTopicPrefix.get(docPrefix);
        if (topicMap != null && topicMap.containsKey(lang)) {
            return topicMap.get(lang) + " (" + citeStr + "):\n" + englishAnswer;
        }

        return englishAnswer;
    }
}
