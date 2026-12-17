package org.chandrapuri.swasthyasaathi.ai;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Capacitor plugin ("SwasthyaAi") exposing Akhil's local offline RAG + Qwen2.5-0.5B + E5 ONNX pipeline.
 */
@CapacitorPlugin(name = "SwasthyaAi")
public class SwasthyaAiPlugin extends Plugin {
    private SwasthyaAiEngine engine;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        engine = new SwasthyaAiEngine(getContext());
        engine.warmupAsync();
    }

    @PluginMethod
    public void getHealth(PluginCall call) {
        executor.execute(() -> {
            try {
                JSObject res = engine.getHealth();
                call.resolve(res);
            } catch (Exception e) {
                JSObject fallback = new JSObject();
                fallback.put("status", "error");
                fallback.put("offline", true);
                fallback.put("note", e.getMessage());
                call.resolve(fallback);
            }
        });
    }

    @PluginMethod
    public void ask(PluginCall call) {
        String questionText = call.getString("question_text", "");
        String memberId = call.getString("member_id", null);
        String preferredLanguage = call.getString("preferred_language", null);
        if (questionText == null || questionText.trim().isEmpty()) {
            call.reject("question_text must not be empty.", "INVALID_ARGUMENT");
            return;
        }
        executor.execute(() -> {
            try {
                JSObject res = engine.ask(questionText, memberId, preferredLanguage);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(
                    e.getMessage() != null ? e.getMessage() : "On-device AI inference failed.",
                    "AI_INFERENCE_FAILED",
                    e
                );
            }
        });
    }

    @PluginMethod
    public void getSection(PluginCall call) {
        String sectionId = call.getString("section_id", "");
        if (sectionId == null || sectionId.trim().isEmpty()) {
            call.reject("section_id is required.", "INVALID_ARGUMENT");
            return;
        }
        executor.execute(() -> {
            try {
                JSObject res = engine.getSection(sectionId);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(
                    e.getMessage() != null ? e.getMessage() : "Protocol section lookup failed.",
                    "SECTION_NOT_FOUND",
                    e
                );
            }
        });
    }
}
