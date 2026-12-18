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
    private static final Pattern BENGALI_SCRIPT_RE = Pattern.compile("[\\u0980-\\u09FF]");
    private static final Pattern DEVANAGARI_RE = Pattern.compile("[\\u0900-\\u097F]");
    private static final Pattern INDIC_SCRIPT_RE = Pattern.compile("[\\u0900-\\u0D7F]");
    private static final Pattern MARATHI_CUES_RE = Pattern.compile(
        "(?:गरोदर|तपासणी|रक्तक्षय|असेल|करावे|आहेत|आहे|बाळ|मुलाला|डोकेदुखी|पाय|अंगावर)"
    );
    private static final Pattern HINDI_DEVANAGARI_VERB_RE = Pattern.compile(
        "(?:^|\\s)(?:है|हैं|था|थी|थे|होता|होती|होते|करें|करना|चाहिए|नहीं|कब|क्या|कैसे|कितना|कितनी|कितने|दें|लें|बताएं|हो|रहा|रही|रहे)(?=$|[\\s।,.?!])"
    );
    private static final Pattern CLAUSE_BREAK_TOKEN_RE = Pattern.compile(
        "[,;!?\\n]|(?<!\\d)\\.(?!\\d)|(?<![a-z0-9])kaa?ni(?![a-z0-9])|కానీ|కాని",
        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final Pattern TENGLISH_KI_DATIVE_RE = Pattern.compile(
        "\\b[a-z]{2,}\\s+ki\\s+(?:fever|jwaram|jvaram|cough|cold|vomiting|diarrhoea|diarrhea|motions|bleeding|pain|headache|bp|sugar|swelling|fits|seizures|rash|weakness|jaundice|anaemia|anemia|tablet|syrup|dose|vaccine|injection|test|checkup|check-up|problem|issue|10[0-6]|9\\d)\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern HINGLISH_ONLY_CLAUSE_RE = Pattern.compile(
        "\\b(?:hai|hain|nahi|nhi|nai|kya|kab|kaise|kese|kitna|kitni|kitne|karu|kare|karein|karna|chahiye|chahie|raha|rahi|rahe|gaya|gayi|hota|hoti|ko|ka|ke|mein|aur)\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern EXPLICIT_ENGLISH_CUE_RE = Pattern.compile(
        "\\b(?:what|when|where|why|how|which|who|whom|whose|should|shall|does|is|are|was|were|can|could|would|will|my|your|the|this|that|these|those|for|with|without|from|after|before|during|about|give|take|check|refer)\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern TRAILING_INFORM_RE = Pattern.compile("\\s*Inform the ANM/MO now\\.?\\s*$");

    private final Pattern tenglishWordsRe;
    private final Pattern hinglishWordsRe;
    private final Pattern inlineConceptPattern;
    private final Pattern teluguGlossPattern;
    private final Map<String, String> inlineConceptLookup = new HashMap<>();
    private final Map<String, String> langLabels = new HashMap<>();
    private final Map<String, Map<String, String>> sectionSummaries = new HashMap<>();
    private final Map<String, Map<String, String>> docTopicPrefix = new HashMap<>();

    public MultilingualHelper(JSONObject bundle) throws JSONException {
        JSONObject ml = bundle.getJSONObject("multilingual");
        this.tenglishWordsRe = Pattern.compile(ml.getString("tenglish_words_re"), Pattern.CASE_INSENSITIVE);
        this.hinglishWordsRe = Pattern.compile(ml.getString("hinglish_words_re"), Pattern.CASE_INSENSITIVE);

        JSONArray cm = ml.getJSONArray("telugu_concept_map");
        List<String[]> sortedPairs = new ArrayList<>(cm.length());
        for (int i = 0; i < cm.length(); i++) {
            JSONArray pair = cm.getJSONArray(i);
            sortedPairs.add(new String[] { pair.getString(0), pair.getString(1) });
        }
        sortedPairs.sort((a, b) -> Integer.compare(b[0].length(), a[0].length()));
        List<String> branches = new ArrayList<>(sortedPairs.size());
        for (String[] pair : sortedPairs) {
            String src = pair[0];
            String eng = pair[1];
            String normKey = src.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
            inlineConceptLookup.putIfAbsent(normKey, eng);
            StringBuilder quoted = new StringBuilder();
            String[] words = src.trim().split("\\s+");
            for (int w = 0; w < words.length; w++) {
                if (w > 0) quoted.append("\\s+");
                quoted.append(Pattern.quote(words[w]));
            }
            String expr = quoted.toString();
            if (INDIC_SCRIPT_RE.matcher(src).find()) {
                branches.add(expr);
            } else {
                branches.add("(?<!\\w)" + expr + "(?!\\w)");
            }
        }
        this.inlineConceptPattern = branches.isEmpty()
            ? null
            : Pattern.compile(String.join("|", branches), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
        List<String> glossBranches = new ArrayList<>(branches.size() + 1);
        glossBranches.addAll(branches);
        glossBranches.add("[,;!?\\n]|(?<!\\d)\\.(?!\\d)|(?<![a-z0-9])kaa?ni(?![a-z0-9])|కానీ|కాని");
        this.teluguGlossPattern = branches.isEmpty()
            ? CLAUSE_BREAK_TOKEN_RE
            : Pattern.compile(String.join("|", glossBranches), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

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
        return detectLanguage(question, null);
    }

    public String detectLanguage(String question, String preferredLanguage) {
        if (question == null) return "english";
        if (TELUGU_SCRIPT_RE.matcher(question).find()) return "telugu_script";
        if (BENGALI_SCRIPT_RE.matcher(question).find()) return "bengali_script";
        if (DEVANAGARI_RE.matcher(question).find()) {
            return (MARATHI_CUES_RE.matcher(question).find()
                && !HINDI_DEVANAGARI_VERB_RE.matcher(question).find())
                ? "marathi_script"
                : "hindi_script";
        }
        if (tenglishWordsRe.matcher(question).find()) return "tenglish";
        if (TENGLISH_KI_DATIVE_RE.matcher(question).find()
            && !HINGLISH_ONLY_CLAUSE_RE.matcher(question).find()) {
            return "tenglish";
        }
        if (hinglishWordsRe.matcher(question).find()) return "hinglish";
        if (preferredLanguage != null
            && !"english".equals(preferredLanguage)
            && langLabels.containsKey(preferredLanguage)
            && !EXPLICIT_ENGLISH_CUE_RE.matcher(question).find()) {
            return preferredLanguage;
        }
        return "english";
    }

    public String expandForPipeline(String question, String lang) {
        if ("telugu_script".equals(lang) || "tenglish".equals(lang)) {
            if (question == null || teluguGlossPattern == null) return question;
            Matcher m = teluguGlossPattern.matcher(question);
            List<String> out = new ArrayList<>();
            while (m.find()) {
                String token = m.group(0);
                if (CLAUSE_BREAK_TOKEN_RE.matcher(token).matches()) {
                    if (!out.isEmpty() && !".".equals(out.get(out.size() - 1))) {
                        out.add(".");
                    }
                } else {
                    String norm = token.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
                    String eng = inlineConceptLookup.get(norm);
                    if (eng != null && !eng.isEmpty()) {
                        out.add(eng);
                    }
                }
            }
            while (!out.isEmpty() && ".".equals(out.get(out.size() - 1))) {
                out.remove(out.size() - 1);
            }
            String gloss = String.join(" ", out);
            if (gloss.replace(".", "").trim().isEmpty()) {
                return question;
            }
            return question + " . " + gloss;
        }
        if (
            inlineConceptPattern == null
                || (!"hindi_script".equals(lang)
                    && !"marathi_script".equals(lang)
                    && !"bengali_script".equals(lang))
        ) {
            return question;
        }
        Matcher m = inlineConceptPattern.matcher(question);
        StringBuffer sb = new StringBuffer();
        boolean matchedAny = false;
        while (m.find()) {
            String matched = m.group(0);
            String normMatched = matched.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
            String eng = inlineConceptLookup.get(normMatched);
            if (eng != null && !eng.isEmpty()) {
                m.appendReplacement(sb, Matcher.quoteReplacement(matched + " " + eng));
                matchedAny = true;
            }
        }
        if (!matchedAny) return question;
        m.appendTail(sb);
        return sb.toString();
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
                    case "marathi_script":
                        return "आजच ANM / वैद्यकीय अधिकारी (PHC) यांना दाखवा आणि रेफर करा (" + citeStr + "). " + detail;
                    case "bengali_script":
                        return "আজই ANM / মেডিকেল অফিসার (PHC)-কে দেখান এবং রেফার করুন (" + citeStr + ")। " + detail;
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
                    case "marathi_script":
                        return "तात्काळ चंद्रापुरी जिल्हा रुग्णालयात रेफर करा (108/102 वर कॉल करा). आताच ANM/MO यांना कळवा (" + citeStr + "). " + detail;
                    case "bengali_script":
                        return "তৎক্ষণাৎ চন্দ্রাপুরী জেলা হাসপাতালে রেফার করুন (108/102 কল করুন)। এখনই ANM/MO-কে জানান (" + citeStr + ")। " + detail;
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
                case "marathi_script":
                    return "प्रोटोकॉलमध्ये या प्रश्नाची पुरेशी माहिती नाही. कृपया PHC चे वैद्यकीय अधिकारी किंवा तुमच्या ANM यांना विचारा (SCP-1.2, SCP-1.3).";
                case "bengali_script":
                    return "প্রোটোকলে এই প্রশ্নের পর্যাপ্ত তথ্য নেই। অনুগ্রহ করে PHC-এর মেডিকেল অফিসার বা আপনার ANM-কে জিজ্ঞাসা করুন (SCP-1.2, SCP-1.3)।";
                case "tenglish":
                    return "Protocol lo ee prashnaku saraina samacharam ledu. Dayachesi PHC lo Medical Officer leda mee ANM ni adagandi (SCP-1.2, SCP-1.3).";
                case "telugu_script":
                    return "ప్రోటోకాల్‌లో ఈ ప్రశ్నకు సరిపడా సమాచారం లేదు. దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా మీ ANM ని అడగండి (SCP-1.2, SCP-1.3).";
            }
        }

        if (refused || "OUT_OF_SCOPE".equals(category)) {
            if (englishAnswer != null && englishAnswer.contains("PC-PNDT")) {
                switch (lang) {
                    case "hinglish":
                        return "Garbh mein ling jaanch (ladka ya ladki batana) PC-PNDT Act ke tahat kanooni apradh hai aur iski sahayata nahi ki ja sakti. Har garbhavastha mein poora ANC zaroori hai; ANM/Medical Officer se milein (SCP-1.2).";
                    case "hindi_script":
                        return "गर्भ में लिंग जांच (लड़का या लड़की बताना) PC-PNDT कानून के तहत अपराध है और इसकी सहायता नहीं की जा सकती। हर गर्भावस्था में पूरा ANC आवश्यक है; ANM/मेडिकल ऑफिसर से मिलें (SCP-1.2)।";
                    case "marathi_script":
                        return "गर्भाचे लिंग निदान करणे PC-PNDT कायद्यानुसार गुन्हा आहे आणि त्यासाठी मदत करता येत नाही. प्रत्येक गर्भधारणेत पूर्ण ANC आवश्यक आहे; ANM/वैद्यकीय अधिकाऱ्यांना भेटा (SCP-1.2).";
                    case "bengali_script":
                        return "গর্ভে লিঙ্গ নির্ধারণ করা PC-PNDT আইনে দণ্ডনীয় অপরাধ এবং এতে সহায়তা করা যায় না। প্রতিটি গর্ভাবস্থায় সম্পূর্ণ ANC প্রয়োজন; ANM/মেডিকেল অফিসারের সাথে যোগাযোগ করুন (SCP-1.2)।";
                    case "tenglish":
                        return "Garbham lo linga nirdharana (abbayi leda ammayi cheppadam) PC-PNDT chattam prakaram neram, diniki sahayam cheyalemu. Prati pregnancy ki purthi ANC tappanisari; ANM/Medical Officer ni kalavandi (SCP-1.2).";
                    case "telugu_script":
                        return "గర్భంలో లింగ నిర్ధారణ (అబ్బాయి లేదా అమ్మాయి చెప్పడం) PC-PNDT చట్టం ప్రకారం నేరం, దీనికి సహాయం చేయలేము. ప్రతి గర్భధారణకు పూర్తి ANC అవసరం; ANM/మెడికల్ ఆఫీసర్‌ను కలవండి (SCP-1.2).";
                }
            }
            switch (lang) {
                case "hinglish":
                    return "Yeh mere ASHA protocol book ke scope se bahar hai (" + citeStr + "). Kripya PHC ke Medical Officer ya ANM se poochein. Agar koi danger sign ho to turant refer karein (ESC-1.1).";
                case "hindi_script":
                    return "यह मेरी ASHA प्रोटोकॉल पुस्तक के दायरे से बाहर है (" + citeStr + ")। कृपया PHC के मेडिकल ऑफिसर या ANM से पूछें। कोई खतरे का लक्षण हो तो तुरंत रेफर करें (ESC-1.1)।";
                case "marathi_script":
                    return "हे माझ्या ASHA प्रोटोकॉल पुस्तकाच्या मर्यादेबाहेर आहे (" + citeStr + "). कृपया PHC वैद्यकीय अधिकारी किंवा ANM यांना विचारा. धोक्याचे लक्षण असल्यास तात्काळ रेफर करा (ESC-1.1).";
                case "bengali_script":
                    return "এটি আমার ASHA প্রোটোকল বইয়ের পরিধির বাইরে (" + citeStr + ")। অনুগ্রহ করে PHC মেডিকেল অফিসার বা ANM-কে জিজ্ঞাসা করুন। কোনো বিপদ চিহ্ন থাকলে তৎক্ষণাৎ রেফার করুন (ESC-1.1)।";
                case "tenglish":
                    return "Idi naa ASHA protocol book paridhi bayata undi (" + citeStr + "). Dayachesi PHC Medical Officer leda ANM ni adagandi. Danger signs unte ventane refer cheyandi (ESC-1.1).";
                case "telugu_script":
                    return "ఇది నా ASHA ప్రోటోకాల్ పుస్తక పరిధి బయట ఉంది (" + citeStr + "). దయచేసి PHC మెడికల్ ఆఫీసర్ లేదా ANM ని అడగండి. ప్రమాద సంకేతాలు ఉంటే వెంటనే రిఫర్ చేయండి (ESC-1.1).";
            }
        }

        if ("CLARIFICATION_REQUIRED".equals(category)) {
            if ("CHD-1.3".equals(topId)) {
                switch (lang) {
                    case "hinglish":
                        return "Sahi matra ke liye bachche ki umar batayein: 2 mahine se kam mein zinc nahi dete; 2–6 mahine = 10 mg (aadhi goli); 6 mahine–5 saal = 20 mg (1 goli) rozana 14 din tak (CHD-1.3).";
                    case "hindi_script":
                        return "सही मात्रा के लिए बच्चे की उम्र बताएं: 2 महीने से कम में ज़िंक नहीं देते; 2–6 महीने = 10 mg (आधी गोली); 6 महीने–5 साल = 20 mg (1 गोली) रोज़ाना 14 दिन तक (CHD-1.3)।";
                    case "tenglish":
                        return "Sariyaina dose kosam bidda vayasu cheppandi: 2 nelala lopu ivvaru; 2–6 nelalu = 10 mg (sagam tablet); 6 nelalu–5 samvatsaralu = 20 mg (1 tablet) roju 14 rojulu (CHD-1.3).";
                    case "telugu_script":
                        return "సరైన మోతాదు కోసం బిడ్డ వయసు చెప్పండి: 2 నెలల లోపు జింక్ ఇవ్వరు; 2–6 నెలలు = 10 mg (సగం మాత్ర); 6 నెలలు–5 సంవత్సరాలు = 20 mg (1 మాత్ర) రోజుకు 14 రోజులు (CHD-1.3).";
                }
            } else if ("CHD-3.1".equals(topId)) {
                switch (lang) {
                    case "hinglish":
                        return "Sahi niyam ke liye bachche ki umar batayein: tez saans ki seema 2 mahine se kam mein >=60/min, 2–12 mahine mein >=50/min, aur 12 mahine–5 saal mein >=40/min hai (CHD-3.1).";
                    case "hindi_script":
                        return "सही नियम के लिए बच्चे की उम्र बताएं: तेज़ साँस की सीमा 2 महीने से कम में >=60/मिनट, 2–12 महीने में >=50/मिनट, और 12 महीने–5 साल में >=40/मिनट है (CHD-3.1)।";
                    case "tenglish":
                        return "Sariyaina rule kosam bidda vayasu cheppandi: vegamga swasa 2 nelala lopu >=60/min, 2–12 nelalu >=50/min, mariyu 12 nelalu–5 yellu >=40/min (CHD-3.1).";
                    case "telugu_script":
                        return "సరైన నియమం కోసం బిడ్డ వయసు చెప్పండి: వేగంగా శ్వాస 2 నెలల లోపు >=60/నిమిషం, 2–12 నెలలు >=50/నిమిషం, మరియు 12 నెలలు–5 సంవత్సరాలు >=40/నిమిషం (CHD-3.1).";
                }
            } else if ("ANC-3.1".equals(topId)) {
                switch (lang) {
                    case "hinglish":
                        return "Garbhavastha ka mahina/trimester batayein: 1st/3rd trimester mein anaemia 11.0 g/dL se kam (mild 10.0–10.9, moderate 7.0–9.9); 2nd trimester mein 10.5 g/dL se kam (mild 9.5–10.4, moderate 7.0–9.4) par maana jaata hai (ANC-3.1).";
                    case "hindi_script":
                        return "गर्भावस्था का महीना/तिमाही बताएं: 1st/3rd तिमाही में एनीमिया 11.0 g/dL से कम (हल्का 10.0–10.9, मध्यम 7.0–9.9); 2nd तिमाही में 10.5 g/dL से कम (हल्का 9.5–10.4, मध्यम 7.0–9.4) माना जाता है (ANC-3.1)।";
                    case "tenglish":
                        return "Pregnancy nela/trimester cheppandi: 1st/3rd trimester lo anaemia 11.0 g/dL kanna takkuva (mild 10.0–10.9, moderate 7.0–9.9); 2nd trimester lo 10.5 g/dL kanna takkuva (mild 9.5–10.4, moderate 7.0–9.4) (ANC-3.1).";
                    case "telugu_script":
                        return "గర్భధారణ నెల/త్రైమాసికం చెప్పండి: 1st/3rd త్రైమాసికంలో రక్తహీనత 11.0 g/dL కంటే తక్కువ (mild 10.0–10.9, moderate 7.0–9.9); 2nd త్రైమాసికంలో 10.5 g/dL కంటే తక్కువ (mild 9.5–10.4, moderate 7.0–9.4) (ANC-3.1).";
                }
            } else if ("ANC-4.2".equals(topId)) {
                switch (lang) {
                    case "hinglish":
                        return "Kripya BP check karein aur yeh dekh lein ki chehre/haath par sujan ya tej sar dard na ho: sirf pairon mein halki sujan aur normal BP aakhiri mahinon mein aam baat hai (ANC-4.2).";
                    case "hindi_script":
                        return "कृपया BP जाँचें और सुनिश्चित करें कि चेहरे/हाथ पर सूजन या तेज़ सिर दर्द न हो: केवल पैरों में हल्की सूजन और सामान्य BP अंतिम महीनों में सामान्य बात है (ANC-4.2)।";
                    case "tenglish":
                        return "Dayachesi BP check cheyandi mariyu mukham/chethula vaapu leda tivra thala noppi ledu ani chudandi: normal BP tho kevalam kaalla vaapu late pregnancy lo sahajam (ANC-4.2).";
                    case "telugu_script":
                        return "దయచేసి BP పరీక్షించండి మరియు ముఖం/చేతుల వాపు లేదా తీవ్రమైన తలనొప్పि లేదని నిర్ధారించండి: సాధారణ BP తో కేవలం కాళ్లలో స్వల్ప వాపు చివరి నెలల్లో సాధారణం (ANC-4.2).";
                }
            }
            switch (lang) {
                case "hinglish":
                    return "Sahi dose/niyam batane ke liye kripya poori jaankari dein (jaise umar, wajan ya reading) (" + citeStr + ").";
                case "hindi_script":
                    return "सही नियम बताने के लिए कृपया अधिक जानकारी दें (जैसे उम्र, वजन या रीडिंग) (" + citeStr + ")।";
                case "marathi_script":
                    return "अचूक नियम सांगण्यासाठी कृपया अधिक माहिती द्या (उदा. वय, वजन किंवा रीडिंग) (" + citeStr + ").";
                case "bengali_script":
                    return "সঠিক নিয়ম জানাতে অনুগ্রহ করে আরও তথ্য দিন (যেমন বয়স, ওজন বা রিডিং) (" + citeStr + ")।";
                case "tenglish":
                    return "Sariyaina rule cheppadaniki dayachesi vayasu, baruvu leda reading vivaralu ivvandi (" + citeStr + ").";
                case "telugu_script":
                    return "సరైన నియమం చెప్పడానికి దయచేసి వయస్సు, బరువు లేదా రీడింగ్ వివరాలు ఇవ్వండి (" + citeStr + ").";
            }
        }

        if (secSummary != null && !secSummary.isEmpty()) {
            StringBuilder out = new StringBuilder(secSummary);
            String topDoc = topId.contains("-") ? topId.substring(0, topId.indexOf('-')) : topId;
            for (int i = 1; i < cited.size(); i++) {
                String extraId = cited.get(i);
                String extraDoc = extraId.contains("-") ? extraId.substring(0, extraId.indexOf('-')) : extraId;
                boolean relatedSection = extraDoc.equals(topDoc) || "ESC".equals(extraDoc) || "VIS".equals(extraDoc);
                if (!relatedSection || secSummary.contains(extraId)) continue;
                Map<String, String> extraMap = sectionSummaries.get(extraId);
                String extraSummary = extraMap != null ? extraMap.get(lang) : null;
                if (extraSummary != null && !extraSummary.isEmpty() && !extraSummary.equals(secSummary)) {
                    if (out.length() + extraSummary.length() + 2 <= 460) {
                        out.append("\n\n").append(extraSummary);
                    }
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
