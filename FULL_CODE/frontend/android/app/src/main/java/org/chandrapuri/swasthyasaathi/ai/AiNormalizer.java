package org.chandrapuri.swasthyasaathi.ai;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact Java port of FULL_CODE/ai/normalize.py, FULL_CODE/ai/glossary.py, and table_to_sentences().
 */
public final class AiNormalizer {
    private static final Pattern NON_WORD_RE = Pattern.compile("[^\\p{L}\\p{N}\\p{M}_\\s/.\\-\\u0900-\\u0D7F]+");
    private static final Pattern VOWEL_FOLD_RE = Pattern.compile("\\bfeet\\b|(?<=[a-z])(aa|ee|oo)");
    private static final Pattern WS_RE = Pattern.compile("\\s+");

    private final Set<String> stopwords;
    private final Map<String, List<String>> glossary;
    private final Map<String, Pattern> glossaryPatterns;

    AiNormalizer() {
        this.stopwords = Collections.emptySet();
        this.glossary = Collections.emptyMap();
        this.glossaryPatterns = Collections.emptyMap();
    }

    public AiNormalizer(JSONObject bundle) {
        Set<String> sw = new HashSet<>();
        JSONArray swArr = bundle.optJSONArray("stopwords");
        if (swArr != null) {
            for (int i = 0; i < swArr.length(); i++) {
                sw.add(swArr.optString(i));
            }
        }
        this.stopwords = sw;

        Map<String, List<String>> gl = new LinkedHashMap<>();
        Map<String, Pattern> gp = new LinkedHashMap<>();
        JSONObject glObj = bundle.optJSONObject("glossary");
        if (glObj != null) {
            Iterator<String> keys = glObj.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                JSONArray arr = glObj.optJSONArray(k);
                List<String> list = new ArrayList<>();
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        list.add(arr.optString(i));
                    }
                }
                gl.put(k, list);
                boolean hasNonAscii = false;
                for (int j = 0; j < k.length(); j++) {
                    if (k.charAt(j) > 127) {
                        hasNonAscii = true;
                        break;
                    }
                }
                String pat = hasNonAscii
                    ? "(?:^|(?<=[\\s.,?!;:/()\\-]))" + Pattern.quote(k) + "(?=$|[\\s.,?!;:/()\\-])"
                    : "(?<!\\w)" + Pattern.quote(k) + "(?!\\w)";
                gp.put(k, Pattern.compile(pat));
            }
        }
        this.glossary = gl;
        this.glossaryPatterns = gp;
    }

    public String fold(String text) {
        if (text == null) return "";
        String t = Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        t = NON_WORD_RE.matcher(t).replaceAll(" ");
        Matcher m = VOWEL_FOLD_RE.matcher(t);
        StringBuffer sb = new StringBuffer();
        while (m.find()) {
            String g = m.group(1);
            if (g == null) {
                m.appendReplacement(sb, "feet");
            } else if ("aa".equals(g)) {
                m.appendReplacement(sb, "a");
            } else if ("ee".equals(g)) {
                m.appendReplacement(sb, "i");
            } else {
                m.appendReplacement(sb, "u");
            }
        }
        m.appendTail(sb);
        String folded = sb.toString().replace('w', 'v');
        return WS_RE.matcher(folded).replaceAll(" ").trim();
    }

    public List<String> tokens(String text) {
        String f = fold(text);
        if (f.isEmpty()) return List.of();
        String[] parts = WS_RE.split(f);
        List<String> out = new ArrayList<>(parts.length);
        for (String p : parts) {
            if (!p.isEmpty()) out.add(p);
        }
        return out;
    }

    public List<String> bmTokens(String text) {
        List<String> raw = tokens(text);
        List<String> out = new ArrayList<>(raw.size());
        for (String t : raw) {
            if (t.length() > 1 && !stopwords.contains(t)) {
                out.add(t);
            }
        }
        return out;
    }

    public String expand(String question) {
        if (question == null) return "";
        String q = question.toLowerCase(Locale.ROOT);
        Set<String> extra = new LinkedHashSet<>();
        for (Map.Entry<String, Pattern> entry : glossaryPatterns.entrySet()) {
            if (entry.getValue().matcher(q).find()) {
                List<String> ws = glossary.get(entry.getKey());
                if (ws != null) {
                    extra.addAll(ws);
                }
            }
        }
        if (extra.isEmpty()) return question;
        return question + " " + String.join(" ", extra);
    }

    public static String tableToSentences(String text) {
        if (text == null) return "";
        String[] lines = text.split("\\r?\\n", -1);
        List<String> out = new ArrayList<>();
        String[] header = null;
        for (String line : lines) {
            String trimmed = line.trim();
            if (!trimmed.startsWith("|")) {
                out.add(line);
                header = null;
                continue;
            }
            String inner = trimmed.replaceAll("^\\|+|\\|+$", "");
            String[] cells = inner.split("\\|", -1);
            for (int i = 0; i < cells.length; i++) {
                cells[i] = cells[i].trim();
            }
            boolean isSep = true;
            for (String cell : cells) {
                for (int i = 0; i < cell.length(); i++) {
                    char c = cell.charAt(i);
                    if (c != '-' && c != ':' && c != ' ') {
                        isSep = false;
                        break;
                    }
                }
                if (!isSep) break;
            }
            if (isSep) continue;
            if (header == null) {
                header = cells;
                continue;
            }
            int cols = Math.min(header.length, cells.length);
            List<String> pairs = new ArrayList<>(cols);
            for (int i = 0; i < cols; i++) {
                pairs.add(header[i] + ": " + cells[i]);
            }
            out.add(String.join("; ", pairs));
        }
        return String.join("\n", out);
    }
}
