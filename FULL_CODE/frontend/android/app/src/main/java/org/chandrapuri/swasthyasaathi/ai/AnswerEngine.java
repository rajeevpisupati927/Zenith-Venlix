package org.chandrapuri.swasthyasaathi.ai;

import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.ProtocolSection;
import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.RetrievalResult;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact Java port of FULL_CODE/ai/answer.py:
 * extractive sentence scorer, grounded() verification, SYSTEM prompt, and local Qwen2.5 phrasing.
 */
public final class AnswerEngine {
    public static final String SYSTEM_PROMPT =
        "You assist ASHA and ANM health workers. Answer ONLY from the supplied protocol text. "
            + "Copy all numbers, thresholds, durations, and section IDs exactly as written. "
            + "Use simple practical language (English or Hinglish matching the question). "
            + "At most 2 short sentences. Never invent doses, thresholds, or referral rules. "
            + "If the supplied protocol text does not answer the question, reply exactly: NOT_IN_PROTOCOL";

    public static final Pattern SEC_ID_RE = Pattern.compile("\\b([A-Z]{2,4}-\\d+\\.\\d+)\\b");
    private static final Pattern SPLIT_RE = Pattern.compile("(?<=[.!?])\\s+|\\n+");
    private static final Pattern NUM_RE = Pattern.compile("\\d+(?:\\.\\d+)?");
    private static final Pattern MD_RE = Pattern.compile("[*_`#>|]+");

    private final AiNormalizer normalizer;
    private final LlamaBridge llamaBridge;
    private final String insufficientFallback;
    private final int maxCitations;
    private final int maxAnswerChars;

    public static final class AnswerOutput {
        public final String text;
        public final List<String> sourceIds;
        public final boolean insufficient;
        public final boolean usedLlm;
        public final boolean groundedOk;
        public final String error;

        public AnswerOutput(
            String text,
            List<String> sourceIds,
            boolean insufficient,
            boolean usedLlm,
            boolean groundedOk,
            String error
        ) {
            this.text = text;
            this.sourceIds = sourceIds;
            this.insufficient = insufficient;
            this.usedLlm = usedLlm;
            this.groundedOk = groundedOk;
            this.error = error;
        }
    }

    private static final class SentCand {
        final double score;
        final int rank;
        final int idx;
        final String sent;

        SentCand(double score, int rank, int idx, String sent) {
            this.score = score;
            this.rank = rank;
            this.idx = idx;
            this.sent = sent;
        }
    }

    public AnswerEngine(
        AiNormalizer normalizer,
        LlamaBridge llamaBridge,
        String insufficientFallback,
        int maxCitations,
        int maxAnswerChars
    ) {
        this.normalizer = normalizer;
        this.llamaBridge = llamaBridge;
        this.insufficientFallback = insufficientFallback;
        this.maxCitations = maxCitations;
        this.maxAnswerChars = maxAnswerChars;
    }

    public static String cleanMd(String s) {
        if (s == null) return "";
        String stripped = MD_RE.matcher(s).replaceAll("");
        int start = 0, end = stripped.length();
        while (start < end && isTrimChar(stripped.charAt(start))) start++;
        while (end > start && isTrimChar(stripped.charAt(end - 1))) end--;
        return stripped.substring(start, end);
    }

    private static boolean isTrimChar(char c) {
        return Character.isWhitespace(c) || c == '-' || c == '\u2022' || c == ':';
    }

    private Set<String> sentTokens(String text) {
        Set<String> out = new LinkedHashSet<>();
        for (String t : normalizer.bmTokens(text)) {
            out.add(t);
            if (t.indexOf('-') >= 0 || t.indexOf('/') >= 0) {
                for (String part : t.split("[-–—/]+")) {
                    if (part.length() > 1) out.add(part);
                }
            }
        }
        return out;
    }

    public String extractive(String question, List<ProtocolSection> sections, int maxChars) {
        int lim = Math.min(2, sections.size());
        if (lim == 0) return "";
        Set<String> q = sentTokens(normalizer.expand(question));
        List<SentCand> cands = new ArrayList<>();

        for (int rank = 0; rank < lim; rank++) {
            ProtocolSection sec = sections.get(rank);
            Set<String> titleToks = sentTokens(sec.title);
            int titleOverlap = 0;
            for (String t : q) if (titleToks.contains(t)) titleOverlap++;

            String body = AiNormalizer.tableToSentences(sec.text);
            String[] rawSents = SPLIT_RE.split(body);
            for (int j = 0; j < rawSents.length; j++) {
                String sent = cleanMd(rawSents[j]);
                if (sent.length() < 8) continue;
                Set<String> st = sentTokens(sent);
                int ov = 0;
                for (String t : q) if (st.contains(t)) ov++;
                double prec = (double) ov / Math.max(1, st.size());
                double numBonus = NUM_RE.matcher(sent).find() ? 0.10 : 0.0;
                double score = ov + prec + 0.25 * titleOverlap + numBonus - 0.85 * rank;
                cands.add(new SentCand(score, rank, j, sent));
            }
        }

        cands.sort((a, b) -> {
            int c = Double.compare(b.score, a.score);
            if (c != 0) return c;
            c = Integer.compare(a.rank, b.rank);
            if (c != 0) return c;
            return Integer.compare(a.idx, b.idx);
        });

        List<SentCand> chosen = new ArrayList<>();
        int usedLen = 0;
        for (SentCand item : cands) {
            int addLen = item.sent.length() + (chosen.isEmpty() ? 0 : 1);
            if (chosen.isEmpty() || (chosen.size() < 4 && usedLen + addLen <= maxChars)) {
                chosen.add(item);
                usedLen += addLen;
                if (chosen.size() >= 4) break;
            }
        }
        chosen.sort((a, b) -> {
            int c = Integer.compare(a.rank, b.rank);
            return c != 0 ? c : Integer.compare(a.idx, b.idx);
        });
        StringBuilder sb = new StringBuilder();
        for (SentCand item : chosen) {
            if (sb.length() > 0) sb.append(' ');
            sb.append(item.sent);
        }
        String core = sb.toString().trim();
        if (core.isEmpty()) core = cleanMd(sections.get(0).text);
        return trimWordBoundary(core, maxChars);
    }

    public static String trimWordBoundary(String text, int maxChars) {
        if (text == null) return "";
        String s = text.trim();
        if (maxChars <= 0 || s.length() <= maxChars) return s;
        String cut = s.substring(0, maxChars);
        int sp = cut.lastIndexOf(' ');
        if (sp >= maxChars / 2) {
            return cut.substring(0, sp).replaceAll("[\\s,;:-]+$", "").trim();
        }
        return cut.trim();
    }

    public boolean grounded(String answer, List<ProtocolSection> sections) {
        if (answer == null || answer.isEmpty() || answer.toUpperCase(Locale.ROOT).contains("NOT_IN_PROTOCOL")) {
            return false;
        }
        int lim = Math.min(2, sections.size());
        Set<String> allowedIds = new HashSet<>();
        StringBuilder srcAll = new StringBuilder();
        for (int i = 0; i < lim; i++) {
            ProtocolSection s = sections.get(i);
            allowedIds.add(s.id);
            srcAll.append(s.id).append(' ').append(s.title).append(' ').append(s.text).append(' ');
        }
        Matcher cm = SEC_ID_RE.matcher(answer);
        while (cm.find()) {
            if (!allowedIds.contains(cm.group(1))) return false;
        }
        Set<String> srcNums = new HashSet<>();
        Matcher nmSrc = NUM_RE.matcher(srcAll.toString());
        while (nmSrc.find()) srcNums.add(nmSrc.group());

        Matcher nmAns = NUM_RE.matcher(answer);
        while (nmAns.find()) {
            if (!srcNums.contains(nmAns.group())) return false;
        }
        return true;
    }

    public AnswerOutput answer(String question, List<RetrievalResult> hits) {
        List<ProtocolSection> secs = new ArrayList<>();
        for (RetrievalResult h : hits) {
            if (h.section != null && !h.section.id.isEmpty()) {
                secs.add(h.section);
                if (secs.size() >= maxCitations) break;
            }
        }
        boolean hasText = false;
        for (ProtocolSection s : secs) {
            if (s.text != null && !s.text.trim().isEmpty()) {
                hasText = true;
                break;
            }
        }
        if (secs.isEmpty() || !hasText) {
            return new AnswerOutput(
                insufficientFallback, List.of("SCP-1.3", "SCP-1.2"), true, false, false, null
            );
        }

        List<String> cite = new ArrayList<>();
        for (int i = 0; i < Math.min(maxCitations, secs.size()); i++) {
            cite.add(secs.get(i).id);
        }

        String core = extractive(question, secs, 360);
        String baseText = core + " (" + cite.get(0) + ")";
        String baseClipped = baseText.length() > maxAnswerChars ? baseText.substring(0, maxAnswerChars) : baseText;

        if (llamaBridge == null || !llamaBridge.isOpen()) {
            return new AnswerOutput(
                insufficientFallback,
                List.of("SCP-1.3", "SCP-1.2"),
                true,
                false,
                false,
                "Local Qwen model is not loaded"
            );
        }

        String extra;
        try {
            StringBuilder ctxSb = new StringBuilder();
            int lim = Math.min(2, secs.size());
            for (int i = 0; i < lim; i++) {
                ProtocolSection s = secs.get(i);
                if (i > 0) ctxSb.append("\n\n");
                String txt = s.text.length() > 900 ? s.text.substring(0, 900) : s.text;
                ctxSb.append('[').append(s.id).append("] ").append(s.title).append('\n').append(txt);
            }
            String userPrompt = "Protocol text:\n" + ctxSb + "\n\nQuestion: " + question;
            extra = llamaBridge.generate(SYSTEM_PROMPT, userPrompt, 96);
            extra = extra == null ? "" : extra.trim();
        } catch (Exception exc) {
            return new AnswerOutput(baseClipped, cite, false, false, true, exc.getMessage());
        }

        if (extra.toUpperCase(Locale.ROOT).contains("NOT_IN_PROTOCOL")) {
            Set<String> qToks = new HashSet<>(normalizer.bmTokens(normalizer.expand(question)));
            StringBuilder sAll = new StringBuilder();
            for (ProtocolSection s : secs) {
                sAll.append(s.title).append(' ')
                    .append(AiNormalizer.tableToSentences(s.text)).append(' ')
                    .append(String.join(" ", s.localTerms)).append(' ');
            }
            Set<String> sToks = new HashSet<>(normalizer.bmTokens(sAll.toString()));
            boolean overlaps = false;
            for (String qt : qToks) {
                if (sToks.contains(qt)) {
                    overlaps = true;
                    break;
                }
            }
            if (!overlaps) {
                return new AnswerOutput(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"), true, true, false, null
                );
            }
            return new AnswerOutput(baseClipped, cite, false, true, true, null);
        }

        if (grounded(extra, secs)) {
            String combined = baseText + " " + extra;
            if (combined.length() <= maxAnswerChars) {
                return new AnswerOutput(combined, cite, false, true, true, null);
            }
            return new AnswerOutput(baseClipped, cite, false, true, true, null);
        }

        return new AnswerOutput(baseClipped, cite, false, true, false, null);
    }
}
