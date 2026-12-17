package org.chandrapuri.swasthyasaathi;

import android.content.Context;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import com.getcapacitor.JSObject;

import org.chandrapuri.swasthyasaathi.ai.SwasthyaAiEngine;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.util.Arrays;
import java.util.Locale;

import static org.junit.Assert.assertTrue;

/**
 * Repeatable on-device physical Android benchmark exercising the genuine offline SwasthyaAiEngine.
 * Invoked via `adb shell am instrument` by FULL_CODE/scripts/benchmark_android.ps1.
 */
@RunWith(AndroidJUnit4.class)
public class SwasthyaAiBenchmarkTest {
    private static final String TAG = "SwasthyaPerf";

    private static final String[] QUESTIONS = new String[] {
        "3rd ANC kab hota hai?",
        "What is checked at an ANC check-up?",
        "ANC checkup lo BP mariyu Hb enduku check chestaru?",
        "How much ORS after each loose stool for a 1 year old child?",
        "Child 14 weeks due vaccines?",
        "When are HBNC home visits done after institutional delivery?",
        "MUAC below 11.5 cm child has oedema on both feet?",
        "garbhini ko raktasravam ho raha hai kya karein?",
        "Amoxicillin dose for 3 year old child?",
        "BP 145/92 in NCD patient follow up?"
    };

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) deleteRecursive(c);
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    @Test
    public void measureOnDeviceAiInitAnd10Questions() throws Exception {
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File aiDir = new File(appContext.getFilesDir(), "swasthya_ai");

        // 1. Cold init (fresh unpack + E5 ONNX + FAISS + Qwen GGUF)
        deleteRecursive(aiDir);
        SwasthyaAiEngine coldEngine = new SwasthyaAiEngine(appContext);
        coldEngine.ensureInitialized();
        JSObject coldHealth = coldEngine.getHealth();
        assertTrue("Cold AI init must report llm_loaded=true", coldHealth.optBoolean("llm_loaded", false));

        // 2. Warm init (cached filesDir/swasthya_ai assets)
        SwasthyaAiEngine warmEngine = new SwasthyaAiEngine(appContext);
        warmEngine.ensureInitialized();
        JSObject warmHealth = warmEngine.getHealth();
        assertTrue("Warm AI init must report llm_loaded=true", warmHealth.optBoolean("llm_loaded", false));

        // 3. Warm-up inference pass (excluded from median/worst latency table)
        warmEngine.ask("Early pregnancy ANC registration weeks?", null);

        // 4. Measure 10 representative protocol questions
        long[] latenciesMs = new long[QUESTIONS.length];
        JSONArray perQuestion = new JSONArray();
        long totalWall0 = SystemClock.elapsedRealtime();
        long totalCpu0 = Process.getElapsedCpuTime();

        for (int i = 0; i < QUESTIONS.length; i++) {
            String q = QUESTIONS[i];
            long q0 = SystemClock.elapsedRealtime();
            JSObject ans = warmEngine.ask(q, null);
            long wallMs = SystemClock.elapsedRealtime() - q0;
            latenciesMs[i] = wallMs;

            JSONObject meta = ans.optJSONObject("metadata");
            JSONObject perf = meta != null ? meta.optJSONObject("perf") : null;
            JSONObject item = new JSONObject();
            item.put("index", i + 1);
            item.put("question_id", ans.optString("question_id"));
            item.put("category", meta != null ? meta.optString("category") : "");
            item.put("detected_language", meta != null ? meta.optString("detected_language") : "");
            item.put("escalate", ans.optBoolean("escalate"));
            item.put("refused", ans.optBoolean("refused"));
            item.put("wall_ms", wallMs);
            item.put("retrieval_ms", perf != null ? perf.optLong("retrieval_ms", -1) : -1);
            item.put("answer_ms", perf != null ? perf.optLong("answer_ms", -1) : -1);
            item.put("cpu_ms", perf != null ? perf.optLong("process_cpu_ms", -1) : -1);
            item.put("rss_mb", perf != null ? perf.optDouble("rss_mb", -1) : -1);
            item.put("peak_hwm_mb", perf != null ? perf.optDouble("peak_hwm_mb", -1) : -1);
            perQuestion.put(item);
        }

        long batchWallMs = SystemClock.elapsedRealtime() - totalWall0;
        long batchCpuMs = Process.getElapsedCpuTime() - totalCpu0;

        long[] sorted = Arrays.copyOf(latenciesMs, latenciesMs.length);
        Arrays.sort(sorted);
        double medianMs = sorted.length % 2 == 0
            ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2.0
            : sorted[sorted.length / 2];
        long worstMs = sorted[sorted.length - 1];

        JSONObject summary = new JSONObject();
        summary.put("cold_init", new JSONObject(coldHealth.toString()));
        summary.put("warm_init", new JSONObject(warmHealth.toString()));
        summary.put("median_latency_ms", Math.round(medianMs * 10.0) / 10.0);
        summary.put("worst_latency_ms", worstMs);
        summary.put("batch_wall_ms", batchWallMs);
        summary.put("batch_process_cpu_ms", batchCpuMs);
        summary.put("questions", perQuestion);

        Log.i(TAG, "SWASTHYA_BENCHMARK_JSON " + summary.toString());
    }
}
