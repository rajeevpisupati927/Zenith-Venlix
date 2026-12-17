package org.chandrapuri.swasthyasaathi.ai;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.os.SystemClock;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import org.chandrapuri.swasthyasaathi.ai.AnswerEngine.AnswerOutput;
import org.chandrapuri.swasthyasaathi.ai.DangerEngine.DangerResult;
import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.ProtocolSection;
import org.chandrapuri.swasthyasaathi.ai.HybridRetriever.RetrievalResult;
import org.chandrapuri.swasthyasaathi.ai.ScopeClassifier.ScopeResult;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;

/**
 * Complete 6-gate offline RAG + local Qwen2.5-0.5B + E5 ONNX inference engine on Android.
 * Unpacks bundled assets/ai/* into filesDir/swasthya_ai/ without cloud calls or fabricated answers.
 */
public final class SwasthyaAiEngine {
    private static final String TAG = "SwasthyaAiEngine";
    private static final String ASSET_DIR = "ai";
    private static final String TARGET_DIR = "swasthya_ai";
    private static final String LLM_FILENAME = "qwen2.5-0.5b-instruct-q4_k_m.gguf";
    private static final String ONNX_FILENAME = "model.onnx";
    private static final long MIN_FREE_SPACE_BYTES = 1_100_000_000L;

    private final Context appContext;
    private final Object initLock = new Object();
    private final Object askLock = new Object();

    private volatile boolean initializing = false;
    private volatile boolean initialized = false;
    private volatile String initError = null;
    private volatile String initStage = "idle";

    private JSONObject rulesBundle;
    private Map<String, ProtocolSection> sectionById = Collections.emptyMap();
    private AiNormalizer normalizer;
    private DangerEngine dangerEngine;
    private ScopeClassifier scopeClassifier;
    private MultilingualHelper multilingual;
    private E5Embedder embedder;
    private LlamaBridge llamaBridge;
    private HybridRetriever retriever;
    private AnswerEngine answerEngine;

    private double cosFloor = 0.80;
    private int topK = 3;
    private int maxCitations = 2;
    private String referralFacility = "Chandrapuri District Hospital";
    private String insufficientFallback =
        "The protocol does not have enough information to answer this safely. "
            + "Please ask the Medical Officer at the PHC (or your ANM) (SCP-1.2, SCP-1.3).";

    public SwasthyaAiEngine(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public void warmupAsync() {
        synchronized (initLock) {
            if (initialized || initializing) return;
            initializing = true;
            initStage = "unpacking_assets";
        }
        Thread t = new Thread(() -> {
            try {
                ensureInitialized();
            } catch (Throwable err) {
                Log.w(TAG, "Background AI warmup failed: " + err.getMessage());
            }
        }, "SwasthyaAiInit");
        t.setDaemon(true);
        t.start();
    }

    public void ensureLightMetadata() throws IOException {
        synchronized (initLock) {
            if (rulesBundle != null && !sectionById.isEmpty()) return;
            try {
                String rulesJson = readAssetString(ASSET_DIR + "/ai_rules_bundle.json");
                String secJson = readAssetString(ASSET_DIR + "/sections.json");
                rulesBundle = new JSONObject(rulesJson);
                JSONObject cfg = rulesBundle.optJSONObject("config");
                if (cfg != null) {
                    cosFloor = cfg.optDouble("cos_floor", 0.80);
                    topK = cfg.optInt("top_k", 3);
                    maxCitations = cfg.optInt("max_citations", 2);
                    referralFacility = cfg.optString("referral_facility", referralFacility);
                    insufficientFallback = cfg.optString("insufficient_fallback", insufficientFallback);
                }
                List<ProtocolSection> list = HybridRetriever.loadSections(new JSONArray(secJson));
                Map<String, ProtocolSection> map = new LinkedHashMap<>();
                for (ProtocolSection s : list) map.put(s.id, s);
                sectionById = map;
            } catch (Exception e) {
                throw new IOException("Failed reading AI metadata from assets: " + e.getMessage(), e);
            }
        }
    }

    public void ensureInitialized() throws Exception {
        if (initialized) return;
        synchronized (initLock) {
            if (initialized) return;
            initializing = true;
            initError = null;
            try {
                ensureLightMetadata();

                if (!LlamaBridge.isLibraryLoaded()) {
                    throw new IllegalStateException(
                        "Native llama.cpp library failed to load (" + LlamaBridge.getLibraryLoadError() + ")"
                    );
                }

                File baseDir = new File(appContext.getFilesDir(), TARGET_DIR);
                if (!baseDir.exists() && !baseDir.mkdirs()) {
                    throw new IOException("Unable to create AI storage directory: " + baseDir);
                }

                initStage = "unpacking_models";
                long freeBytes = baseDir.getUsableSpace();
                File ggufDst = new File(baseDir, LLM_FILENAME);
                File onnxDst = new File(baseDir, ONNX_FILENAME);
                if ((!ggufDst.exists() || !onnxDst.exists()) && freeBytes > 0 && freeBytes < MIN_FREE_SPACE_BYTES) {
                    throw new IOException(
                        "Insufficient free device storage for offline AI models (~1.1 GB needed, "
                            + (freeBytes / (1024 * 1024)) + " MB available)."
                    );
                }

                unpackAssetIfNeeded(ASSET_DIR + "/e5_vocab.bin", new File(baseDir, "e5_vocab.bin"));
                File faissDst = new File(baseDir, "faiss_vectors.bin");
                unpackAssetIfNeeded(ASSET_DIR + "/faiss_vectors.bin", faissDst);
                unpackAssetIfNeeded(ASSET_DIR + "/" + ONNX_FILENAME, onnxDst);
                unpackAssetIfNeeded(ASSET_DIR + "/" + LLM_FILENAME, ggufDst);

                int cores = Runtime.getRuntime().availableProcessors();
                int embThreads = Math.max(2, Math.min(4, cores / 2));
                int llmThreads = Math.max(2, Math.min(4, cores));

                initStage = "initializing_rules";
                normalizer = new AiNormalizer(rulesBundle);
                dangerEngine = new DangerEngine(rulesBundle, normalizer);
                scopeClassifier = new ScopeClassifier(rulesBundle, dangerEngine);
                multilingual = new MultilingualHelper(rulesBundle);

                initStage = "loading_e5_onnx";
                File vocabDst = new File(baseDir, "e5_vocab.bin");
                embedder = E5Embedder.open(onnxDst, vocabDst, embThreads);

                initStage = "loading_retriever";
                List<ProtocolSection> orderedSecs = new ArrayList<>(sectionById.values());
                retriever = new HybridRetriever(orderedSecs, faissDst, embedder, normalizer);

                initStage = "loading_qwen_gguf";
                llamaBridge = new LlamaBridge();
                llamaBridge.open(ggufDst, 2048, llmThreads);

                int maxChars = rulesBundle.optJSONObject("config") != null
                    ? rulesBundle.getJSONObject("config").optInt("max_answer_chars", 400)
                    : 400;
                answerEngine = new AnswerEngine(
                    normalizer,
                    llamaBridge,
                    insufficientFallback,
                    maxCitations,
                    maxChars
                );

                initStage = "ready";
                initialized = true;
                initError = null;
                Log.i(TAG, "SwasthyaAi initialized offline (" + orderedSecs.size() + " sections)");
            } catch (Throwable t) {
                Throwable root = (t.getCause() != null) ? t.getCause() : t;
                initError = t == root
                    ? (t.getClass().getSimpleName() + ": " + t.getMessage())
                    : (t.getClass().getSimpleName() + " (" + root.getClass().getSimpleName() + ": " + root.getMessage() + ")");
                initStage = "error";
                initialized = false;
                if (t instanceof OutOfMemoryError) {
                    throw new IllegalStateException("Out of memory loading on-device AI models: " + t.getMessage(), t);
                }
                if (t instanceof Exception) {
                    throw (Exception) t;
                }
                throw new IllegalStateException(initError, t);
            } finally {
                initializing = false;
            }
        }
    }

    public JSObject getHealth() {
        JSObject out = new JSObject();
        try {
            ensureLightMetadata();
        } catch (IOException ignored) {
        }

        boolean assetsBundled = hasAsset(ASSET_DIR + "/" + LLM_FILENAME) && hasAsset(ASSET_DIR + "/" + ONNX_FILENAME);
        out.put("service", "swasthya-saathi-ai-native");
        out.put("offline", true);
        out.put("sections_count", sectionById.size());
        out.put("assets_bundled", assetsBundled);
        out.put("native_jni_loaded", LlamaBridge.isLibraryLoaded());

        if (initialized && llamaBridge != null && llamaBridge.isOpen()) {
            out.put("status", "ok");
            out.put("model", LLM_FILENAME + " + e5_onnx");
            out.put("llm_loaded", true);
            out.put("note", "On-device offline RAG + Qwen2.5-0.5B + E5 ONNX ready (" + LlamaBridge.systemInfo() + ").");
            return out;
        }

        if (!assetsBundled) {
            out.put("status", "model_missing");
            out.put("model", "unavailable");
            out.put("llm_loaded", false);
            out.put("note", "Bundled on-device AI models missing in APK assets/ai/.");
            return out;
        }

        if (!LlamaBridge.isLibraryLoaded()) {
            out.put("status", "error");
            out.put("model", "unavailable");
            out.put("llm_loaded", false);
            out.put("note", "Unsupported ABI or missing native libswasthya_llama.so: " + LlamaBridge.getLibraryLoadError());
            return out;
        }

        if (initError != null) {
            out.put("status", "error");
            out.put("model", LLM_FILENAME);
            out.put("llm_loaded", false);
            out.put("note", "On-device AI initialization failed: " + initError);
            return out;
        }

        // Assets are bundled and JNI is ready; trigger background warmup cleanly.
        warmupAsync();
        out.put("status", initializing ? "loading" : "ok");
        out.put("model", LLM_FILENAME + " + e5_onnx");
        out.put("llm_loaded", initialized);
        out.put("note", initializing
            ? "Preparing on-device AI models offline (" + initStage + ")..."
            : "On-device AI runtime ready to initialize.");
        return out;
    }

    public JSObject getSection(String sectionId) throws Exception {
        ensureLightMetadata();
        if (sectionId == null || sectionId.trim().isEmpty()) {
            throw new IllegalArgumentException("section_id is required");
        }
        ProtocolSection sec = sectionById.get(sectionId.trim());
        if (sec == null) {
            String upper = sectionId.trim().toUpperCase(Locale.ROOT);
            for (Map.Entry<String, ProtocolSection> e : sectionById.entrySet()) {
                if (e.getKey().toUpperCase(Locale.ROOT).equals(upper)) {
                    sec = e.getValue();
                    break;
                }
            }
        }
        if (sec == null) {
            throw new IllegalArgumentException("Protocol section '" + sectionId + "' not found.");
        }
        JSObject out = new JSObject();
        out.put("section_id", sec.id);
        out.put("title", sec.title);
        out.put("content", sec.text);
        out.put("document", sec.doc);
        return out;
    }

    public JSObject ask(String rawQuestion, String memberId) throws Exception {
        long t0 = SystemClock.elapsedRealtime();
        String question = rawQuestion == null ? "" : rawQuestion.trim();
        if (question.isEmpty()) {
            throw new IllegalArgumentException("question_text must not be empty.");
        }

        ensureInitialized();

        String lang = multilingual.detectLanguage(question);
        String pipelineQuestion = multilingual.expandForPipeline(question, lang);

        synchronized (askLock) {
            // GATE 1 — Deterministic emergency detection
            DangerResult d = dangerEngine.check(pipelineQuestion);
            if (d.fired) {
                List<String> cite = DangerEngine.topCitedIds(d, maxCitations);
                String urg = d.urgency != null ? d.urgency : "IMMEDIATE_108";
                String topId = cite.isEmpty() ? "" : cite.get(0);
                String eng = buildEscalationAnswer(topId, urg, pipelineQuestion);
                return buildAskResponse(
                    eng, cite, "EMERGENCY_HANDLED_BY_DANGER_ENGINE", urg,
                    true, false, urg, cite, null, lang, memberId, t0
                );
            }

            // GATE 2 — Deterministic scope & refusal
            ScopeResult s = scopeClassifier.classify(pipelineQuestion, d);
            if ("OUT_OF_SCOPE".equals(s.category)) {
                List<String> cite = s.sourceIds.isEmpty() ? List.of("SCP-1.2") : s.sourceIds;
                return buildAskResponse(
                    s.message, cite, "OUT_OF_SCOPE", null,
                    false, true, s.reason, null, null, lang, memberId, t0
                );
            }
            if ("INSUFFICIENT_INFORMATION".equals(s.category)) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, s.reason, null, null, lang, memberId, t0
                );
            }
            if ("CLARIFICATION_REQUIRED".equals(s.category)) {
                return buildAskResponse(
                    s.message, s.sourceIds, "CLARIFICATION_REQUIRED", null,
                    false, false, s.reason, null, null, lang, memberId, t0
                );
            }

            // GATE 3 — Hybrid BM25 + E5 ONNX retrieval
            List<RetrievalResult> hits = retriever.search(pipelineQuestion, topK);

            // GATE 4 — Evidence confidence validation
            String evReason = validateEvidence(hits);
            if (evReason != null) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, evReason, null, hits, lang, memberId, t0
                );
            }

            // GATE 5 — Grounded answer generation (local Qwen2.5-0.5B + extractive base)
            AnswerOutput ansOut = answerEngine.answer(pipelineQuestion, hits);

            // GATE 6 — Output & citation validation
            String outReason = validateOutput(ansOut, hits);
            if (outReason != null) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, outReason, null, hits, lang, memberId, t0
                );
            }

            return buildAskResponse(
                ansOut.text, ansOut.sourceIds, "IN_SCOPE", null,
                false, false, "answered_from_protocol", null, hits, lang, memberId, t0
            );
        }
    }

    private String buildEscalationAnswer(String hitId, String urgency, String question) {
        ProtocolSection sec = sectionById.get(hitId);
        String snippet = "";
        if (sec != null) {
            if (!question.isEmpty()) {
                snippet = answerEngine.extractive(question, List.of(sec), 290);
            } else {
                String clean = AnswerEngine.cleanMd(sec.text);
                snippet = clean.length() > 290 ? clean.substring(0, 290).trim() : clean;
            }
        }
        String prefix = "SAME_DAY_MO".equals(urgency)
            ? "Refer to the Medical Officer the SAME DAY (" + hitId + ")."
            : "REFER IMMEDIATELY to " + referralFacility + " (call 108/102). Danger sign (" + hitId + "):";
        String suffix = "SAME_DAY_MO".equals(urgency)
            ? "Do not wait; confirm with ANM/MO."
            : "Inform the ANM/MO now.";
        return snippet.isEmpty() ? (prefix + " " + suffix).trim() : (prefix + " " + snippet + " " + suffix).trim();
    }

    private String validateEvidence(List<RetrievalResult> hits) {
        if (hits == null || hits.isEmpty()) return "empty_retrieval";
        int lim = Math.min(2, hits.size());
        double maxSim = Double.NEGATIVE_INFINITY;
        boolean hasLex = false;
        for (int i = 0; i < lim; i++) {
            RetrievalResult h = hits.get(i);
            if (h.similarity > maxSim) maxSim = h.similarity;
            if (h.bm25Score > 0.0) hasLex = true;
        }
        if (cosFloor > 0.0 && maxSim < cosFloor) {
            return String.format(Locale.US, "low_similarity:%.4f<%.4f", maxSim, cosFloor);
        }
        if (!hasLex) return "no_lexical_evidence";
        return null;
    }

    private String validateOutput(AnswerOutput out, List<RetrievalResult> hits) {
        if (out.insufficient) return "answerer_insufficient";
        String text = out.text == null ? "" : out.text.trim();
        if (text.isEmpty()) return "empty_answer";
        if (out.sourceIds == null || out.sourceIds.isEmpty() || out.sourceIds.size() > maxCitations) {
            return "invalid_citation_count";
        }
        Set<String> retrievedIds = new LinkedHashSet<>();
        Set<String> srcCrossRefs = new LinkedHashSet<>();
        int lim = Math.min(maxCitations, hits.size());
        for (int i = 0; i < lim; i++) {
            RetrievalResult h = hits.get(i);
            retrievedIds.add(h.sectionId);
            Matcher cm = AnswerEngine.SEC_ID_RE.matcher(h.text == null ? "" : h.text);
            while (cm.find()) {
                srcCrossRefs.add(cm.group(1));
            }
        }
        for (String sid : out.sourceIds) {
            if (!retrievedIds.contains(sid)) return "unretrieved_citation:" + sid;
            if (!sectionById.isEmpty() && !sectionById.containsKey(sid)) return "unknown_citation:" + sid;
        }
        Set<String> allowedTextIds = new LinkedHashSet<>(retrievedIds);
        for (String ref : srcCrossRefs) {
            if (sectionById.isEmpty() || sectionById.containsKey(ref)) allowedTextIds.add(ref);
        }
        Matcher tm = AnswerEngine.SEC_ID_RE.matcher(text);
        while (tm.find()) {
            if (!allowedTextIds.contains(tm.group(1))) {
                return "hallucinated_citation_in_text:" + tm.group(1);
            }
        }
        return null;
    }

    private JSObject buildAskResponse(
        String englishAnswer,
        List<String> sourceIds,
        String category,
        String urgency,
        boolean escalate,
        boolean refused,
        String reason,
        List<String> dangerHits,
        List<RetrievalResult> hits,
        String lang,
        String memberId,
        long t0
    ) {
        List<String> cleanIds = new ArrayList<>(new LinkedHashSet<>(sourceIds));
        if (cleanIds.size() > maxCitations) {
            cleanIds = cleanIds.subList(0, maxCitations);
        }

        String localizedAnswer = multilingual.localizeReply(
            englishAnswer, cleanIds, category, urgency, escalate, refused, lang
        );
        String redirectTarget = refused ? "Medical Officer / Supervising ANM (PHC/CHC)" : null;

        JSArray citedArr = new JSArray();
        for (String id : cleanIds) citedArr.put(id);

        JSArray scoresArr = new JSArray();
        if (hits != null) {
            for (RetrievalResult h : hits) {
                JSObject row = new JSObject();
                row.put("section_id", h.sectionId);
                row.put("section_title", h.sectionTitle);
                row.put("similarity", h.similarity);
                row.put("rrf_score", h.rrfScore);
                row.put("bm25_score", h.bm25Score);
                row.put("rank", h.rank);
                scoresArr.put(row);
            }
        }

        JSArray dangerArr = new JSArray();
        if (dangerHits != null) {
            for (String dh : dangerHits) dangerArr.put(dh);
        }

        JSObject meta = new JSObject();
        meta.put("status", "success");
        meta.put("category", category);
        meta.put("urgency", urgency);
        meta.put("reason", reason);
        meta.put("danger_hits", dangerArr);
        meta.put("retrieval_scores", scoresArr);
        meta.put("detected_language", lang);
        meta.put("language_label", multilingual.languageLabel(lang));
        meta.put("english_protocol_answer", englishAnswer);
        meta.put("runtime", "android-on-device");
        if (memberId != null && !memberId.trim().isEmpty()) {
            meta.put("member_id", memberId.trim());
        }
        if (redirectTarget != null) {
            meta.put("redirect_target", redirectTarget);
        }

        double latencyMs = (double) (SystemClock.elapsedRealtime() - t0);

        JSObject resp = new JSObject();
        resp.put("question_id", "q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        resp.put("answer_text", localizedAnswer);
        resp.put("cited_section_ids", citedArr);
        resp.put("escalate", escalate);
        resp.put("refused", refused);
        resp.put("latency_ms", latencyMs);
        if (redirectTarget != null) {
            resp.put("redirect_target", redirectTarget);
        }
        resp.put("metadata", meta);
        return resp;
    }

    private boolean hasAsset(String path) {
        AssetManager am = appContext.getAssets();
        try (InputStream is = am.open(path)) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private String readAssetString(String path) throws IOException {
        try (InputStream is = appContext.getAssets().open(path);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private void unpackAssetIfNeeded(String assetPath, File dstFile) throws IOException {
        AssetManager am = appContext.getAssets();
        long expectedSize = -1L;
        try (AssetFileDescriptor afd = am.openFd(assetPath)) {
            expectedSize = afd.getLength();
        } catch (IOException ignored) {
            // Compressed asset fallback: stream length check below
        }
        if (dstFile.exists() && expectedSize > 0 && dstFile.length() == expectedSize) {
            return;
        }
        File tmpFile = new File(dstFile.getParentFile(), dstFile.getName() + ".tmp");
        try (InputStream in = am.open(assetPath, AssetManager.ACCESS_STREAMING);
             FileOutputStream out = new FileOutputStream(tmpFile)) {
            byte[] buf = new byte[1024 * 1024];
            int read;
            while ((read = in.read(buf)) != -1) {
                out.write(buf, 0, read);
            }
            out.getFD().sync();
        }
        if (dstFile.exists() && !dstFile.delete()) {
            throw new IOException("Unable to overwrite stale AI file: " + dstFile);
        }
        if (!tmpFile.renameTo(dstFile)) {
            throw new IOException("Unable to finalize unpacked AI file: " + dstFile);
        }
    }
}
