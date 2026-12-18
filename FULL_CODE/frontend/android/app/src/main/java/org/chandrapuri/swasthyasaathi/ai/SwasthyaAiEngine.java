package org.chandrapuri.swasthyasaathi.ai;

import android.app.ActivityManager;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.os.Process;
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

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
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
    private static final String PERF_TAG = "SwasthyaPerf";
    private static final String ASSET_DIR = "ai";
    private static final String TARGET_DIR = "swasthya_ai";
    private static final String LLM_FILENAME = "qwen2.5-0.5b-instruct-q4_k_m.gguf";
    private static final String ONNX_FILENAME = "model.onnx";
    private static final long MIN_FREE_SPACE_BYTES = 750_000_000L;
    private static final long LOW_RAM_DEVICE_THRESHOLD_BYTES = 3_758_096_384L; // 3.5 GiB
    private static final int LLAMA_CONTEXT_SIZE = 1024;

    private final Context appContext;
    private final Object initLock = new Object();
    private final Object askLock = new Object();

    private volatile boolean rulesReady = false;
    private volatile boolean retrieverReady = false;
    private volatile boolean initializing = false;
    private volatile boolean initialized = false;
    private volatile String initError = null;
    private volatile String initStage = "idle";

    private volatile String lastInitMode = "uninitialized";
    private volatile long lastInitMs = -1L;
    private volatile long lastUnpackMs = -1L;
    private volatile long lastE5LoadMs = -1L;
    private volatile long lastRetrieverLoadMs = -1L;
    private volatile long lastLlamaLoadMs = -1L;
    private volatile double lastInitRssMb = -1.0;
    private volatile double lastInitPeakHwmMb = -1.0;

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
    private int maxAnswerChars = 400;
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
                ensureRulesReady();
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
                    maxAnswerChars = cfg.optInt("max_answer_chars", 400);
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

    private boolean isLowRamDevice() {
        try {
            ActivityManager am = (ActivityManager) appContext.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return false;
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            return mi.totalMem > 0 && mi.totalMem <= LOW_RAM_DEVICE_THRESHOLD_BYTES;
        } catch (Throwable ignored) {
            return false;
        }
    }

    public void ensureRulesReady() throws Exception {
        if (rulesReady) return;
        synchronized (initLock) {
            if (rulesReady) return;
            ensureLightMetadata();
            normalizer = new AiNormalizer(rulesBundle);
            dangerEngine = new DangerEngine(rulesBundle, normalizer);
            scopeClassifier = new ScopeClassifier(rulesBundle, dangerEngine);
            multilingual = new MultilingualHelper(rulesBundle);
            if (llamaBridge == null) {
                llamaBridge = new LlamaBridge();
            }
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
            rulesReady = true;
        }
    }

    private File prepareBaseDirAndCheckSpace() throws IOException {
        File baseDir = new File(appContext.getFilesDir(), TARGET_DIR);
        if (!baseDir.exists() && !baseDir.mkdirs()) {
            throw new IOException("Unable to create AI storage directory: " + baseDir);
        }
        long freeBytes = baseDir.getUsableSpace();
        File ggufDst = new File(baseDir, LLM_FILENAME);
        File onnxDst = new File(baseDir, ONNX_FILENAME);
        if ((!ggufDst.exists() || !onnxDst.exists()) && freeBytes > 0 && freeBytes < MIN_FREE_SPACE_BYTES) {
            throw new IOException(
                "Insufficient free device storage for offline AI models (~750 MB needed, "
                    + (freeBytes / (1024 * 1024)) + " MB available)."
            );
        }
        return baseDir;
    }

    public void ensureRetrieverReady() throws Exception {
        if (retrieverReady) return;
        synchronized (initLock) {
            if (retrieverReady) return;
            ensureRulesReady();
            File baseDir = prepareBaseDirAndCheckSpace();
            initStage = "unpacking_retriever";
            long unpackT0 = SystemClock.elapsedRealtime();
            boolean unpackedAny = false;
            File vocabDst = new File(baseDir, "e5_vocab.bin");
            File faissDst = new File(baseDir, "faiss_vectors.bin");
            File onnxDst = new File(baseDir, ONNX_FILENAME);
            unpackedAny |= unpackAssetIfNeeded(ASSET_DIR + "/e5_vocab.bin", vocabDst);
            unpackedAny |= unpackAssetIfNeeded(ASSET_DIR + "/faiss_vectors.bin", faissDst);
            unpackedAny |= unpackAssetIfNeeded(ASSET_DIR + "/" + ONNX_FILENAME, onnxDst);
            lastUnpackMs = Math.max(0L, lastUnpackMs) + (SystemClock.elapsedRealtime() - unpackT0);
            if (unpackedAny) {
                lastInitMode = "cold_unpack";
            } else if ("uninitialized".equals(lastInitMode)) {
                lastInitMode = "warm_cached";
            }

            int cores = Runtime.getRuntime().availableProcessors();
            int embThreads = Math.max(2, Math.min(4, cores / 2));

            initStage = "loading_e5_onnx";
            long e5T0 = SystemClock.elapsedRealtime();
            embedder = E5Embedder.open(onnxDst, vocabDst, embThreads);
            lastE5LoadMs = SystemClock.elapsedRealtime() - e5T0;

            initStage = "loading_retriever";
            long retT0 = SystemClock.elapsedRealtime();
            List<ProtocolSection> orderedSecs = new ArrayList<>(sectionById.values());
            retriever = new HybridRetriever(orderedSecs, faissDst, embedder, normalizer);
            lastRetrieverLoadMs = SystemClock.elapsedRealtime() - retT0;
            retrieverReady = true;
        }
    }

    public void ensureLlmReady() throws Exception {
        if (initialized && llamaBridge != null && llamaBridge.isOpen()) return;
        synchronized (initLock) {
            if (initialized && llamaBridge != null && llamaBridge.isOpen()) return;
            ensureRulesReady();
            if (!LlamaBridge.isLibraryLoaded()) {
                throw new IllegalStateException(
                    "Native llama.cpp library failed to load (" + LlamaBridge.getLibraryLoadError() + ")"
                );
            }
            File baseDir = prepareBaseDirAndCheckSpace();
            initStage = "unpacking_qwen_gguf";
            long unpackT0 = SystemClock.elapsedRealtime();
            File ggufDst = new File(baseDir, LLM_FILENAME);
            boolean unpacked = unpackAssetIfNeeded(ASSET_DIR + "/" + LLM_FILENAME, ggufDst);
            lastUnpackMs = Math.max(0L, lastUnpackMs) + (SystemClock.elapsedRealtime() - unpackT0);
            if (unpacked) {
                lastInitMode = "cold_unpack";
            } else if ("uninitialized".equals(lastInitMode)) {
                lastInitMode = "warm_cached";
            }

            int cores = Runtime.getRuntime().availableProcessors();
            int llmThreads = Math.max(2, Math.min(4, cores));
            initStage = "loading_qwen_gguf";
            long llamaT0 = SystemClock.elapsedRealtime();
            if (llamaBridge == null) {
                llamaBridge = new LlamaBridge();
            }
            llamaBridge.open(ggufDst, LLAMA_CONTEXT_SIZE, llmThreads);
            lastLlamaLoadMs = SystemClock.elapsedRealtime() - llamaT0;
            initStage = "ready";
            initialized = true;
            initError = null;
        }
    }

    public void ensureInitialized() throws Exception {
        if (initialized) return;
        synchronized (initLock) {
            if (initialized) return;
            initializing = true;
            initError = null;
            final long initT0 = SystemClock.elapsedRealtime();
            final long initCpu0 = Process.getElapsedCpuTime();
            try {
                lastUnpackMs = 0L;
                ensureRetrieverReady();
                if (!isLowRamDevice()) {
                    ensureLlmReady();
                } else {
                    initStage = "ready_low_ram_lazy_llm";
                    initialized = true;
                }

                long totalInitMs = SystemClock.elapsedRealtime() - initT0;
                long initCpuMs = Process.getElapsedCpuTime() - initCpu0;
                double[] memMb = readProcMemoryMb();
                lastInitMs = totalInitMs;
                lastInitRssMb = memMb[0];
                lastInitPeakHwmMb = memMb[1];

                int cores = Runtime.getRuntime().availableProcessors();
                int embThreads = Math.max(2, Math.min(4, cores / 2));
                int llmThreads = Math.max(2, Math.min(4, cores));
                Log.i(TAG, "SwasthyaAi initialized offline (" + sectionById.size() + " sections, lowRam=" + isLowRamDevice() + ")");
                Log.i(
                    PERF_TAG,
                    String.format(
                        Locale.US,
                        "SWASTHYA_PERF_INIT {\"init_mode\":\"%s\",\"total_init_ms\":%d,\"unpack_ms\":%d,\"e5_load_ms\":%d,\"retriever_load_ms\":%d,\"llama_load_ms\":%d,\"cpu_ms\":%d,\"rss_mb\":%.1f,\"peak_hwm_mb\":%.1f,\"emb_threads\":%d,\"llm_threads\":%d,\"low_ram_lazy_llm\":%b}",
                        lastInitMode, totalInitMs, lastUnpackMs, lastE5LoadMs, lastRetrieverLoadMs, lastLlamaLoadMs, initCpuMs,
                        memMb[0], memMb[1], embThreads, llmThreads, isLowRamDevice()
                    )
                );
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
            double[] liveMemMb = readProcMemoryMb();
            out.put("status", "ok");
            out.put("model", LLM_FILENAME + " + e5_onnx");
            out.put("llm_loaded", true);
            out.put("init_mode", lastInitMode);
            out.put("init_ms", lastInitMs);
            out.put("unpack_ms", lastUnpackMs);
            out.put("e5_load_ms", lastE5LoadMs);
            out.put("retriever_load_ms", lastRetrieverLoadMs);
            out.put("llama_load_ms", lastLlamaLoadMs);
            out.put("rss_mb", liveMemMb[0] >= 0 ? liveMemMb[0] : lastInitRssMb);
            out.put("peak_hwm_mb", liveMemMb[1] >= 0 ? liveMemMb[1] : lastInitPeakHwmMb);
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
        return ask(rawQuestion, memberId, null);
    }

    public JSObject ask(String rawQuestion, String memberId, String preferredLanguage) throws Exception {
        long t0 = SystemClock.elapsedRealtime();
        long cpu0 = Process.getElapsedCpuTime();
        String question = rawQuestion == null ? "" : rawQuestion.trim();
        if (question.isEmpty()) {
            throw new IllegalArgumentException("question_text must not be empty.");
        }

        ensureRulesReady();

        String lang = multilingual.detectLanguage(question, preferredLanguage);
        String pipelineQuestion = multilingual.expandForPipeline(question, lang);

        synchronized (askLock) {
            long tGateStart = SystemClock.elapsedRealtime();
            // GATE 1 — Deterministic emergency detection
            DangerResult d = dangerEngine.check(pipelineQuestion);
            if (d.fired) {
                List<String> cite = DangerEngine.topCitedIds(d, maxCitations);
                String urg = d.urgency != null ? d.urgency : "IMMEDIATE_108";
                String topId = cite.isEmpty() ? "" : cite.get(0);
                String eng = buildEscalationAnswer(topId, urg, pipelineQuestion);
                return buildAskResponse(
                    eng, cite, "EMERGENCY_HANDLED_BY_DANGER_ENGINE", urg,
                    true, false, urg, cite, null, lang, memberId, t0, cpu0, 0L, 0L
                );
            }

            // GATE 2 — Deterministic scope & refusal
            ScopeResult s = scopeClassifier.classify(pipelineQuestion, d);
            if ("OUT_OF_SCOPE".equals(s.category)) {
                List<String> cite = s.sourceIds.isEmpty() ? List.of("SCP-1.2") : s.sourceIds;
                return buildAskResponse(
                    s.message, cite, "OUT_OF_SCOPE", null,
                    false, true, s.reason, null, null, lang, memberId, t0, cpu0, 0L, 0L
                );
            }
            if ("INSUFFICIENT_INFORMATION".equals(s.category)) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, s.reason, null, null, lang, memberId, t0, cpu0, 0L, 0L
                );
            }
            if ("CLARIFICATION_REQUIRED".equals(s.category)) {
                return buildAskResponse(
                    s.message, s.sourceIds, "CLARIFICATION_REQUIRED", null,
                    false, false, s.reason, null, null, lang, memberId, t0, cpu0, 0L, 0L
                );
            }

            // GATE 3 — Hybrid BM25 + E5 ONNX retrieval
            ensureRetrieverReady();
            long tRet0 = SystemClock.elapsedRealtime();
            List<RetrievalResult> hits = retriever.search(pipelineQuestion, topK);
            long retrievalMs = SystemClock.elapsedRealtime() - tRet0;

            // GATE 4 — Evidence confidence validation
            String evReason = validateEvidence(hits);
            if (evReason != null) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, evReason, null, hits, lang, memberId, t0, cpu0, retrievalMs, 0L
                );
            }

            // GATE 5 — Grounded answer generation (local Qwen2.5-0.5B + extractive base fallback)
            try {
                ensureLlmReady();
            } catch (Throwable llmErr) {
                Log.w(TAG, "Proceeding with grounded extractive protocol fallback (LLM unavailable): " + llmErr.getMessage());
            }
            long tAns0 = SystemClock.elapsedRealtime();
            AnswerOutput ansOut = answerEngine.answer(pipelineQuestion, hits);
            long answerMs = SystemClock.elapsedRealtime() - tAns0;

            // GATE 6 — Output & citation validation
            String outReason = validateOutput(ansOut, hits);
            if (outReason != null) {
                return buildAskResponse(
                    insufficientFallback, List.of("SCP-1.3", "SCP-1.2"),
                    "INSUFFICIENT_INFORMATION", null,
                    false, true, outReason, null, hits, lang, memberId, t0, cpu0, retrievalMs, answerMs
                );
            }

            return buildAskResponse(
                ansOut.text, ansOut.sourceIds, "IN_SCOPE", null,
                false, false, "answered_from_protocol", null, hits, lang, memberId, t0, cpu0, retrievalMs, answerMs
            );
        }
    }

    private String buildEscalationAnswer(String hitId, String urgency, String question) {
        String prefix = "SAME_DAY_MO".equals(urgency)
            ? "Refer to the Medical Officer the SAME DAY (" + hitId + ")."
            : "REFER IMMEDIATELY to " + referralFacility + " (call 108/102). Danger sign (" + hitId + "):";
        String suffix = "SAME_DAY_MO".equals(urgency)
            ? "Do not wait; confirm with ANM/MO."
            : "Inform the ANM/MO now.";
        int budget = Math.max(60, maxAnswerChars - prefix.length() - suffix.length() - 2);
        ProtocolSection sec = sectionById.get(hitId);
        String snippet = "";
        if (sec != null) {
            if (!question.isEmpty()) {
                snippet = answerEngine.extractive(question, List.of(sec), budget);
            } else {
                snippet = AnswerEngine.trimWordBoundary(AnswerEngine.cleanMd(sec.text), budget);
            }
        }
        String out = snippet.isEmpty() ? (prefix + " " + suffix).trim() : (prefix + " " + snippet + " " + suffix).trim();
        if (out.length() > maxAnswerChars) {
            int allowedSnip = Math.max(20, maxAnswerChars - prefix.length() - suffix.length() - 2);
            String trimmed = snippet.isEmpty() ? "" : AnswerEngine.trimWordBoundary(snippet, allowedSnip);
            String rebuilt = trimmed.isEmpty() ? (prefix + " " + suffix).trim() : (prefix + " " + trimmed + " " + suffix).trim();
            out = AnswerEngine.trimWordBoundary(rebuilt, maxAnswerChars);
        }
        return out;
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
        long t0,
        long cpu0,
        long retrievalMs,
        long answerMs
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

        long totalAskMs = Math.max(0L, SystemClock.elapsedRealtime() - t0);
        long cpuMs = Math.max(0L, Process.getElapsedCpuTime() - cpu0);
        double[] memMb = readProcMemoryMb();
        double latencyMs = (double) totalAskMs;

        JSObject perf = new JSObject();
        perf.put("total_ms", totalAskMs);
        perf.put("retrieval_ms", retrievalMs);
        perf.put("answer_ms", answerMs);
        perf.put("process_cpu_ms", cpuMs);
        perf.put("rss_mb", memMb[0]);
        perf.put("peak_hwm_mb", memMb[1]);
        meta.put("perf", perf);

        String qid = "q-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        Log.i(
            PERF_TAG,
            String.format(
                Locale.US,
                "SWASTHYA_PERF_ASK {\"question_id\":\"%s\",\"category\":\"%s\",\"escalate\":%b,\"refused\":%b,\"total_ms\":%d,\"retrieval_ms\":%d,\"answer_ms\":%d,\"cpu_ms\":%d,\"rss_mb\":%.1f,\"peak_hwm_mb\":%.1f}",
                qid, category, escalate, refused, totalAskMs, retrievalMs, answerMs, cpuMs, memMb[0], memMb[1]
            )
        );

        JSObject resp = new JSObject();
        resp.put("question_id", qid);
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

    private static double[] readProcMemoryMb() {
        double rssMb = -1.0;
        double hwmMb = -1.0;
        try (BufferedReader br = new BufferedReader(new FileReader("/proc/self/status"))) {
            String line;
            while ((line = br.readLine()) != null) {
                if (line.startsWith("VmRSS:")) {
                    rssMb = parseProcKbLineToMb(line);
                } else if (line.startsWith("VmHWM:")) {
                    hwmMb = parseProcKbLineToMb(line);
                }
            }
        } catch (Throwable ignored) {
        }
        return new double[] { rssMb, hwmMb };
    }

    private static double parseProcKbLineToMb(String line) {
        try {
            String digits = line.replaceAll("[^0-9]", "");
            if (digits.isEmpty()) return -1.0;
            return Math.round((Double.parseDouble(digits) / 1024.0) * 10.0) / 10.0;
        } catch (Throwable ignored) {
            return -1.0;
        }
    }

    private boolean unpackAssetIfNeeded(String assetPath, File dstFile) throws IOException {
        AssetManager am = appContext.getAssets();
        long expectedSize = -1L;
        try (AssetFileDescriptor afd = am.openFd(assetPath)) {
            expectedSize = afd.getLength();
        } catch (IOException ignored) {
            // Compressed asset fallback: stream length check below
        }
        if (dstFile.exists() && expectedSize > 0 && dstFile.length() == expectedSize) {
            return false;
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
        return true;
    }
}
