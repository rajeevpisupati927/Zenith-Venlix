package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Offline multi-locale speech-to-text plugin backed strictly by Vosk (no cloud APIs).
 * - Maps locale -> bundled assets folder -> unpacked directory (te-IN, en-IN, hi-IN)
 * - Keeps at most ONE Vosk Model loaded in memory; closes previous model on locale switch
 * - Captures 16 kHz mono 16-bit PCM directly via AudioRecord (MIC source, 50ms chunks)
 * - Uses gentle bounded software RMS leveling and Kaldi endpointer tuning
 * - Resolves stopListening() once after recognizer.getFinalResult() arrives (with 1500 ms fallback)
 * - Emits non-sensitive session diagnostics ("diag") for device testing without USB debugging
 */
@CapacitorPlugin(
    name = "OfflineVoice",
    permissions = {
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class OfflineVoicePlugin extends Plugin {
    private static final String TAG = "OfflineVoicePlugin";
    private static final String DEFAULT_LOCALE = "te-IN";
    private static final int SAMPLE_RATE_HZ = 16000;
    private static final int CHUNK_SHORTS = 800; // 50 ms frames at 16 kHz
    private static final long FINAL_RESULT_FALLBACK_MS = 1500L;

    /** locale -> { assets folder, unpack target folder } */
    private static final Map<String, String[]> LOCALE_MODELS = new LinkedHashMap<>();

    static {
        LOCALE_MODELS.put("te-IN", new String[] { "vosk-model-small-te", "vosk_model_te" });
        LOCALE_MODELS.put("en-IN", new String[] { "vosk-model-small-en-in", "vosk_model_en_in" });
        LOCALE_MODELS.put("hi-IN", new String[] { "vosk-model-small-hi", "vosk_model_hi" });
    }

    // Gentle bounded software RMS leveling for quiet conversational speech without noise-gate clipping
    private static final double MIN_SPEECH_RMS = 140.0;
    private static final double TARGET_RMS = 2400.0;
    private static final double MAX_SOFT_GAIN = 3.2;

    private final ExecutorService captureExecutor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Object modelLock = new Object();
    private final Object stopLock = new Object();
    private final AtomicLong sessionSeq = new AtomicLong(0);

    private volatile Model model;
    private volatile String modelLocale = null;
    private volatile String loadingLocale = null;
    private volatile String modelState = "idle"; // idle | loading | ready | error | missing
    private volatile String modelError = null;
    private volatile long lastModelLoadMs = -1L;
    private CompletableFuture<Model> modelLoadingFuture;

    private volatile String activeLocale = DEFAULT_LOCALE;
    private volatile String activeModelDir = LOCALE_MODELS.get(DEFAULT_LOCALE)[0];

    private volatile boolean isListening = false;
    private volatile boolean isPreparing = false;
    private volatile boolean stopRequested = false;
    private volatile boolean cancelled = false;

    private final StringBuilder finalBuffer = new StringBuilder();
    private volatile String lastPartial = "";
    private volatile String lastEmittedPartial = "";
    private volatile CountDownLatch captureDoneLatch;
    private volatile AudioRecord activeRecorder;

    private PluginCall stopCallPending = null;
    private long stopCallSessionId = -1L;
    private long resolvedSessionId = -1L;
    private volatile Runnable finalResultFallback = null;

    // Session diagnostics (counts, timings, locale, modelDir only; never transcript text)
    private volatile long activeSessionId = 0L;
    private volatile long sessionStartMs = 0L;
    private volatile long stopRequestedAtMs = -1L;
    private volatile int partialCount = 0;
    private volatile int partialMaxChars = 0;
    private volatile int resultCount = 0;
    private volatile int finalChars = 0;
    private volatile long msStopToFinal = -1L;
    private volatile boolean fallbackUsed = false;

    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if ((focusChange == AudioManager.AUDIOFOCUS_LOSS
            || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT)
            && (isListening || isPreparing)) {
            Log.i(TAG, "Audio focus lost (" + focusChange + "); flushing captured speech cleanly.");
            stopActiveCaptureAndEmit();
        }
    };

    @Override
    public void load() {
        LibVosk.setLogLevel(LogLevel.WARNINGS);
        audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (isModelBundled(DEFAULT_LOCALE)) {
            warmupModelAsync(DEFAULT_LOCALE);
        } else {
            synchronized (modelLock) {
                modelState = "missing";
                modelError = "Bundled offline Telugu speech model (vosk-model-small-te) is missing.";
            }
        }
    }

    private boolean isDebuggableBuild() {
        try {
            Context ctx = getContext();
            return ctx != null
                && (ctx.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        } catch (Exception e) {
            return false;
        }
    }

    private static String normaliseLocale(String requested) {
        if (requested == null || requested.trim().isEmpty()) return DEFAULT_LOCALE;
        String r = requested.trim();
        for (String key : LOCALE_MODELS.keySet()) {
            if (key.equalsIgnoreCase(r)) return key;
        }
        return null;
    }

    private static String languageName(String locale) {
        if ("en-IN".equals(locale)) return "English";
        if ("hi-IN".equals(locale)) return "Hindi";
        return "Telugu";
    }

    private void closeModelLocked() {
        if (model != null) {
            try {
                model.close();
            } catch (Exception ignored) {
            }
            model = null;
            modelLocale = null;
        }
    }

    private CompletableFuture<Model> warmupModelAsync(final String locale) {
        final String[] dirs = LOCALE_MODELS.get(locale);
        synchronized (modelLock) {
            if (model != null && locale.equals(modelLocale)) {
                modelState = "ready";
                return CompletableFuture.completedFuture(model);
            }
            if (modelLoadingFuture != null
                && locale.equals(loadingLocale)
                && !modelLoadingFuture.isCompletedExceptionally()) {
                return modelLoadingFuture;
            }
            if (dirs == null || !isModelBundled(locale)) {
                modelState = "missing";
                modelError = "The offline " + languageName(locale) + " speech model ("
                    + (dirs != null ? dirs[0] : locale) + ") is missing.";
                CompletableFuture<Model> failed = new CompletableFuture<>();
                failed.completeExceptionally(new IOException(modelError));
                return failed;
            }

            // Keep only ONE Vosk model in memory at a time (~300 MB RAM each).
            if (model != null && !locale.equals(modelLocale)) {
                Log.i(TAG, "Switching Vosk model from " + modelLocale + " to " + locale + "; closing old model.");
                closeModelLocked();
            }

            modelState = "loading";
            loadingLocale = locale;
            modelError = null;
            final long t0 = SystemClock.elapsedRealtime();
            CompletableFuture<Model> future = new CompletableFuture<>();
            modelLoadingFuture = future;
            StorageService.unpack(
                getContext(),
                dirs[0],
                dirs[1],
                (Model unpackedModel) -> {
                    synchronized (modelLock) {
                        if (model != null && model != unpackedModel) {
                            closeModelLocked();
                        }
                        model = unpackedModel;
                        modelLocale = locale;
                        loadingLocale = null;
                        modelState = "ready";
                        modelError = null;
                        lastModelLoadMs = SystemClock.elapsedRealtime() - t0;
                    }
                    Log.i(TAG, "Preloaded " + locale + " Vosk model (" + dirs[0] + ") in " + lastModelLoadMs + " ms");
                    future.complete(unpackedModel);
                },
                (IOException exception) -> {
                    Log.e(TAG, "Failed to unpack Vosk model for " + locale, exception);
                    synchronized (modelLock) {
                        modelState = "error";
                        loadingLocale = null;
                        modelError = exception.getMessage() != null
                            ? exception.getMessage()
                            : "Unable to load bundled " + languageName(locale) + " speech model.";
                        if (modelLoadingFuture == future) {
                            modelLoadingFuture = null;
                        }
                    }
                    future.completeExceptionally(exception);
                }
            );
            return future;
        }
    }

    private boolean hasMicrophoneFeature() {
        PackageManager pm = getContext().getPackageManager();
        return pm != null && pm.hasSystemFeature(PackageManager.FEATURE_MICROPHONE);
    }

    private boolean isModelBundled(String locale) {
        String[] dirs = LOCALE_MODELS.get(locale);
        if (dirs == null) return false;
        try {
            String[] entries = getContext().getAssets().list(dirs[0]);
            return entries != null && entries.length > 0;
        } catch (IOException e) {
            return false;
        }
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        String locale = normaliseLocale(call.getString("locale", DEFAULT_LOCALE));
        if (locale == null) locale = DEFAULT_LOCALE;
        String[] dirs = LOCALE_MODELS.get(locale);
        boolean hasMic = hasMicrophoneFeature();
        boolean hasModel = isModelBundled(locale);
        PermissionState micState = getPermissionState("microphone");

        JSArray available = new JSArray();
        for (String key : LOCALE_MODELS.keySet()) {
            if (isModelBundled(key)) {
                available.put(key);
            }
        }

        JSObject ret = new JSObject();
        ret.put("supported", hasMic && hasModel);
        ret.put("hasMicrophone", hasMic);
        ret.put("modelBundled", hasModel);
        ret.put("modelPreloaded", model != null && locale.equals(modelLocale));
        ret.put("modelState", hasModel ? (locale.equals(modelLocale) || locale.equals(loadingLocale) ? modelState : "idle") : "missing");
        if (modelError != null) {
            ret.put("modelError", modelError);
        }
        if (lastModelLoadMs >= 0) {
            ret.put("modelLoadMs", lastModelLoadMs);
        }
        ret.put("permissionState", micState.toString().toLowerCase());
        ret.put("locale", locale);
        ret.put("availableLocales", available);
        ret.put("engine", "vosk-offline");
        ret.put("modelDir", dirs[0]);
        call.resolve(ret);
    }

    @PluginMethod
    public void preloadModel(PluginCall call) {
        String locale = normaliseLocale(call.getString("locale", DEFAULT_LOCALE));
        if (locale == null) {
            rejectTyped(call, "unsupported_locale", "Voice input supports only: " + LOCALE_MODELS.keySet() + ".");
            return;
        }
        if (!isModelBundled(locale)) {
            rejectTyped(
                call,
                "model_missing",
                "Bundled offline " + languageName(locale) + " speech model (" + LOCALE_MODELS.get(locale)[0] + ") is missing."
            );
            return;
        }
        warmupModelAsync(locale).whenComplete((loaded, err) -> {
            if (err != null || loaded == null) {
                rejectTyped(call, "model_missing", modelError != null ? modelError : "Model preload failed.");
                return;
            }
            JSObject ok = new JSObject();
            ok.put("ready", true);
            ok.put("locale", locale);
            ok.put("modelLoadMs", lastModelLoadMs);
            call.resolve(ok);
        });
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        String locale = normaliseLocale(call.getString("locale", DEFAULT_LOCALE));
        if (locale == null) {
            rejectTyped(
                call,
                "unsupported_locale",
                "Voice input supports only: " + LOCALE_MODELS.keySet() + "."
            );
            return;
        }
        if (!hasMicrophoneFeature()) {
            rejectTyped(call, "device_unsupported", "This device does not have a supported microphone.");
            return;
        }
        if (!isModelBundled(locale)) {
            rejectTyped(
                call,
                "model_missing",
                "The offline " + languageName(locale) + " speech model ("
                    + LOCALE_MODELS.get(locale)[0] + ") is not bundled in this build."
            );
            return;
        }
        if (isListening || isPreparing) {
            rejectTyped(call, "already_listening", "Offline voice recognition is already active.");
            return;
        }

        activeLocale = locale;
        activeModelDir = LOCALE_MODELS.get(locale)[0];

        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("microphone", call, "handleMicrophonePermission");
            return;
        }

        beginModelAndRecognition(call, locale);
    }

    @PermissionCallback
    private void handleMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            rejectTyped(
                call,
                "permission_denied",
                "Microphone permission is required for offline voice input. You can still type notes manually."
            );
            return;
        }
        String locale = normaliseLocale(call.getString("locale", activeLocale));
        if (locale == null) locale = DEFAULT_LOCALE;
        activeLocale = locale;
        activeModelDir = LOCALE_MODELS.get(locale)[0];
        beginModelAndRecognition(call, locale);
    }

    private void resetSessionState(long sessionId, String locale) {
        activeSessionId = sessionId;
        sessionStartMs = SystemClock.elapsedRealtime();
        stopRequestedAtMs = -1L;
        partialCount = 0;
        partialMaxChars = 0;
        resultCount = 0;
        finalChars = 0;
        msStopToFinal = -1L;
        fallbackUsed = false;
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";
        synchronized (stopLock) {
            stopCallPending = null;
            stopCallSessionId = -1L;
            resolvedSessionId = -1L;
        }
        cancelFinalResultFallback();
        Log.i(TAG, "Start session #" + sessionId + " locale=" + locale + " modelDir=" + activeModelDir);
    }

    private void beginModelAndRecognition(PluginCall call, final String locale) {
        final long sessionId = sessionSeq.incrementAndGet();
        isPreparing = true;
        cancelled = false;
        stopRequested = false;
        resetSessionState(sessionId, locale);

        Model readyModel;
        synchronized (modelLock) {
            readyModel = (model != null && locale.equals(modelLocale)) ? model : null;
        }
        if (readyModel != null) {
            startCaptureWorker(readyModel, call, sessionId, locale);
            return;
        }

        emitState("loading_model");
        warmupModelAsync(locale).whenComplete((loadedModel, throwable) -> {
            if (throwable != null || loadedModel == null) {
                isPreparing = false;
                String msg = modelError != null
                    ? modelError
                    : "Unable to load bundled offline " + languageName(locale) + " speech model.";
                Log.e(TAG, "Model load error for locale=" + locale + ": " + msg);
                emitError("model_missing", msg);
                rejectTyped(call, "model_missing", msg);
                return;
            }
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                isPreparing = false;
                Log.i(TAG, "Session #" + sessionId + " cancelled/stopped while model was loading; aborting capture.");
                emitState("stopped");
                call.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }
            startCaptureWorker(loadedModel, call, sessionId, locale);
        });
    }

    @SuppressLint("MissingPermission")
    private AudioRecord createBestAudioRecord(int minBufBytes) {
        int recBufBytes = Math.max(minBufBytes * 2, CHUNK_SHORTS * 2 * 8);
        int[] sources = new int[] {
            MediaRecorder.AudioSource.MIC,
            MediaRecorder.AudioSource.VOICE_RECOGNITION
        };
        for (int source : sources) {
            AudioRecord candidate = null;
            try {
                candidate = new AudioRecord(
                    source,
                    SAMPLE_RATE_HZ,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    recBufBytes
                );
                if (candidate.getState() == AudioRecord.STATE_INITIALIZED) {
                    return candidate;
                }
                candidate.release();
            } catch (Exception e) {
                if (candidate != null) {
                    try {
                        candidate.release();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return null;
    }

    private void requestTransientAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setOnAudioFocusChangeListener(focusListener)
                    .build();
                audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                audioManager.requestAudioFocus(
                    focusListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Exception ignored) {
        }
    }

    private void abandonTransientAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
                audioFocusRequest = null;
            } else {
                audioManager.abandonAudioFocus(focusListener);
            }
        } catch (Exception ignored) {
        }
    }

    private double applySoftRmsGain(short[] pcm, int len, double smoothGain) {
        long sumSq = 0L;
        for (int i = 0; i < len; i++) {
            int s = pcm[i];
            sumSq += (long) s * (long) s;
        }
        double rms = Math.sqrt((double) sumSq / Math.max(1, len));
        double targetGain = 1.0;
        if (rms >= MIN_SPEECH_RMS && rms < TARGET_RMS) {
            targetGain = Math.min(MAX_SOFT_GAIN, TARGET_RMS / rms);
        }
        double nextGain = smoothGain * 0.70 + targetGain * 0.30;
        if (nextGain > 1.05) {
            for (int i = 0; i < len; i++) {
                int scaled = (int) Math.round(pcm[i] * nextGain);
                if (scaled > 32767) scaled = 32767;
                else if (scaled < -32768) scaled = -32768;
                pcm[i] = (short) scaled;
            }
        }
        return nextGain;
    }

    private void startCaptureWorker(
        final Model loadedModel,
        final PluginCall startCall,
        final long sessionId,
        final String locale
    ) {
        final CountDownLatch doneLatch = new CountDownLatch(1);
        captureDoneLatch = doneLatch;
        final long startReqMs = SystemClock.elapsedRealtime();

        captureExecutor.execute(() -> {
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                isPreparing = false;
                doneLatch.countDown();
                emitState("stopped");
                startCall.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }

            AudioRecord recorder = null;
            Recognizer recognizer = null;
            boolean resolvedStart = false;
            long firstPartialMs = -1L;
            int framesRead = 0;
            double smoothGain = 1.0;

            try {
                int minBuf = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE_HZ,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                );
                if (minBuf <= 0) {
                    minBuf = CHUNK_SHORTS * 4;
                }
                recorder = createBestAudioRecord(minBuf);
                if (recorder == null) {
                    throw new IOException("Microphone could not initialize (already in use or unsupported).");
                }
                activeRecorder = recorder;

                recognizer = new Recognizer(loadedModel, (float) SAMPLE_RATE_HZ);
                try {
                    recognizer.setEndpointerDelays(5.0f, 1.2f, 25.0f);
                } catch (Throwable ignored) {
                }

                requestTransientAudioFocus();
                recorder.startRecording();
                if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                    throw new IOException("Microphone audio stream failed to start recording.");
                }

                if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                    isPreparing = false;
                    emitState("stopped");
                    startCall.resolve(buildResultPayload("", true, null, buildDiag()));
                    resolvedStart = true;
                    return;
                }

                long micInitMs = SystemClock.elapsedRealtime() - startReqMs;
                isPreparing = false;
                isListening = true;
                emitState("listening");

                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", locale);
                ok.put("micInitMs", micInitMs);
                ok.put("modelLoadMs", lastModelLoadMs);
                startCall.resolve(ok);
                resolvedStart = true;

                short[] pcmBuf = new short[CHUNK_SHORTS];
                while (!stopRequested && !cancelled && sessionSeq.get() == sessionId) {
                    int readShorts = recorder.read(pcmBuf, 0, pcmBuf.length);
                    if (readShorts < 0) {
                        if (stopRequested || cancelled) break;
                        throw new IOException("AudioRecord.read error code " + readShorts);
                    }
                    if (readShorts == 0) {
                        continue;
                    }
                    framesRead++;
                    smoothGain = applySoftRmsGain(pcmBuf, readShorts, smoothGain);

                    boolean phraseCommitted = recognizer.acceptWaveForm(pcmBuf, readShorts);
                    long elapsedMs = SystemClock.elapsedRealtime() - sessionStartMs;
                    if (phraseCommitted) {
                        String text = extractJsonField(recognizer.getResult(), "text");
                        if (!text.isEmpty()) {
                            resultCount++;
                            appendFinalSegment(text);
                            lastPartial = "";
                            if (firstPartialMs < 0) {
                                firstPartialMs = elapsedMs;
                            }
                            if (isDebuggableBuild()) {
                                Log.d(TAG, "onResult #" + resultCount + " (" + elapsedMs + "ms, "
                                    + text.length() + " chars): " + text);
                            } else {
                                Log.i(TAG, "onResult #" + resultCount + " (" + elapsedMs + "ms, "
                                    + text.length() + " chars)");
                            }
                            emitPartialIfChanged(collectTranscript());
                        }
                    } else {
                        String partial = extractJsonField(recognizer.getPartialResult(), "partial");
                        if (!partial.isEmpty()) {
                            partialCount++;
                            if (partial.length() > partialMaxChars) {
                                partialMaxChars = partial.length();
                            }
                            lastPartial = partial;
                            if (firstPartialMs < 0) {
                                firstPartialMs = elapsedMs;
                            }
                            if (isDebuggableBuild()) {
                                Log.d(TAG, "onPartial #" + partialCount + " (" + elapsedMs + "ms, "
                                    + partial.length() + " chars): " + partial);
                            } else {
                                Log.d(TAG, "onPartial #" + partialCount + " (" + elapsedMs + "ms, "
                                    + partial.length() + " chars)");
                            }
                            emitPartialIfChanged(collectTranscript());
                        }
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {
                }

                if (!cancelled && sessionSeq.get() == sessionId) {
                    String tail = extractJsonField(recognizer.getFinalResult(), "text");
                    long finalAtMs = SystemClock.elapsedRealtime();
                    finalChars = tail.length();
                    msStopToFinal = stopRequestedAtMs >= 0L
                        ? Math.max(0L, finalAtMs - stopRequestedAtMs)
                        : 0L;
                    if (!tail.isEmpty()) {
                        appendFinalSegment(tail);
                    }
                    // Final result supersedes the trailing partial of the same utterance.
                    lastPartial = "";
                    if (isDebuggableBuild()) {
                        Log.i(TAG, "onFinalResult session #" + sessionId + " msStopToFinal="
                            + msStopToFinal + "ms finalChars=" + finalChars + " text=" + tail);
                    } else {
                        Log.i(TAG, "onFinalResult session #" + sessionId + " msStopToFinal="
                            + msStopToFinal + "ms finalChars=" + finalChars);
                    }

                    String full = collectTranscript();
                    JSObject metrics = new JSObject();
                    metrics.put("micInitMs", micInitMs);
                    metrics.put("modelLoadMs", lastModelLoadMs);
                    metrics.put("firstPartialMs", firstPartialMs);
                    metrics.put("framesRead", framesRead);
                    if (stopRequestedAtMs >= 0L) {
                        metrics.put("stopFlushMs", msStopToFinal);
                    }
                    resolvePendingStop(sessionId, full, metrics);
                }
            } catch (Exception e) {
                cancelFinalResultFallback();
                isPreparing = false;
                isListening = false;
                Log.e(TAG, "Offline speech capture error on session #" + sessionId, e);
                String msg = e.getMessage() != null ? e.getMessage() : "Offline speech recognition error.";
                emitError("recognition_error", resolvedStart ? msg : ("Unable to start offline speech recognition: " + msg));
                if (!resolvedStart) {
                    rejectTyped(startCall, "recognition_error", "Unable to start offline speech recognition: " + msg);
                } else if (!cancelled) {
                    emitState("stopped");
                    PluginCall pending = takePendingStopForSession(sessionId);
                    if (pending != null) {
                        rejectTyped(pending, "recognition_error", msg);
                    }
                }
            } finally {
                activeRecorder = null;
                abandonTransientAudioFocus();
                if (recorder != null) {
                    try {
                        if (recorder.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                            recorder.stop();
                        }
                    } catch (Exception ignored) {
                    }
                    try {
                        recorder.release();
                    } catch (Exception ignored) {
                    }
                }
                if (recognizer != null) {
                    try {
                        recognizer.close();
                    } catch (Exception ignored) {
                    }
                }
                doneLatch.countDown();
            }
        });
    }

    private void stopActiveCaptureAndEmit() {
        cancelled = false;
        stopRequested = true;
        isPreparing = false;
        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                    rec.stop();
                }
            } catch (Exception ignored) {
            }
        }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        if (!isListening && !isPreparing) {
            Log.i(TAG, "stopListening called while idle; returning collected buffer.");
            call.resolve(buildResultPayload(collectTranscript(), true, null, buildDiag()));
            return;
        }
        if (isPreparing && activeRecorder == null) {
            // Stopped while the model was still unpacking/initializing; abort capture start cleanly.
            cancelled = true;
            stopRequested = true;
            isPreparing = false;
            sessionSeq.incrementAndGet();
            cancelFinalResultFallback();
            Log.i(TAG, "stopListening called while loading model; cancelled cleanly with empty result.");
            emitState("stopped");
            call.resolve(buildResultPayload("", true, null, buildDiag()));
            return;
        }

        final long curSession = activeSessionId;
        stopRequestedAtMs = SystemClock.elapsedRealtime();
        Log.i(TAG, "stopListening called for session #" + curSession + " (arming "
            + FINAL_RESULT_FALLBACK_MS + " ms fallback).");

        synchronized (stopLock) {
            stopCallPending = call;
            stopCallSessionId = curSession;
        }
        // Arm fallback BEFORE stopping capture so onFinalResult can always cancel it.
        scheduleFinalResultFallback(call, curSession);
        emitState("stopping");
        stopActiveCaptureAndEmit();
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        final long oldSession = activeSessionId;
        sessionSeq.incrementAndGet();
        cancelled = true;
        stopRequested = true;
        isPreparing = false;
        isListening = false;
        cancelFinalResultFallback();

        PluginCall pending = takePendingStopAny();
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";

        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                    rec.stop();
                }
            } catch (Exception ignored) {
            }
        }

        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            try {
                latch.await(600, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
            }
        }

        Log.i(TAG, "cancelListening completed for session #" + oldSession);
        emitState("stopped");
        if (pending != null) {
            pending.resolve(buildResultPayload("", true, null, buildDiag()));
        }
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    private void scheduleFinalResultFallback(final PluginCall forStop, final long forSession) {
        cancelFinalResultFallback();
        Runnable r = () -> {
            finalResultFallback = null;
            synchronized (stopLock) {
                if (stopCallPending != forStop || stopCallSessionId != forSession || resolvedSessionId == forSession) {
                    return;
                }
            }
            fallbackUsed = true;
            msStopToFinal = -1L;
            String partialTranscript = collectTranscript();
            Log.w(TAG, "Final result fallback fired after " + FINAL_RESULT_FALLBACK_MS
                + " ms on session #" + forSession + " (chars=" + partialTranscript.length() + ").");
            JSObject metrics = new JSObject();
            metrics.put("stopFlushMs", FINAL_RESULT_FALLBACK_MS);
            metrics.put("modelLoadMs", lastModelLoadMs);
            resolvePendingStop(forSession, partialTranscript, metrics);
        };
        finalResultFallback = r;
        mainHandler.postDelayed(r, FINAL_RESULT_FALLBACK_MS);
    }

    private void cancelFinalResultFallback() {
        Runnable r = finalResultFallback;
        if (r != null) {
            mainHandler.removeCallbacks(r);
            finalResultFallback = null;
        }
    }

    private PluginCall takePendingStopForSession(long sessionId) {
        synchronized (stopLock) {
            if (stopCallSessionId == sessionId) {
                PluginCall p = stopCallPending;
                stopCallPending = null;
                stopCallSessionId = -1L;
                return p;
            }
            return null;
        }
    }

    private PluginCall takePendingStopAny() {
        synchronized (stopLock) {
            PluginCall p = stopCallPending;
            stopCallPending = null;
            stopCallSessionId = -1L;
            return p;
        }
    }

    /** Emits voiceResult and resolves stopListening() at most once per session. */
    private void resolvePendingStop(long sessionId, String transcript, JSObject metrics) {
        cancelFinalResultFallback();
        PluginCall pending;
        synchronized (stopLock) {
            if (resolvedSessionId == sessionId) {
                return;
            }
            resolvedSessionId = sessionId;
            if (stopCallSessionId == sessionId) {
                pending = stopCallPending;
                stopCallPending = null;
                stopCallSessionId = -1L;
            } else {
                pending = null;
            }
        }
        isListening = false;
        isPreparing = false;
        JSObject resultPayload = buildResultPayload(transcript, true, metrics, buildDiag());
        emitState("stopped");
        notifyListeners("voiceResult", resultPayload);
        if (pending != null) {
            pending.resolve(resultPayload);
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (isListening || isPreparing) {
            Log.i(TAG, "App paused during voice capture; stopping cleanly and preserving transcript.");
            stopRequestedAtMs = SystemClock.elapsedRealtime();
            stopActiveCaptureAndEmit();
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        sessionSeq.incrementAndGet();
        cancelled = true;
        stopRequested = true;
        cancelFinalResultFallback();
        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                rec.stop();
            } catch (Exception ignored) {
            }
        }
        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            try {
                latch.await(600, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
            }
        }
        synchronized (modelLock) {
            closeModelLocked();
        }
        captureExecutor.shutdownNow();
    }

    private void appendFinalSegment(String text) {
        synchronized (finalBuffer) {
            if (finalBuffer.length() > 0) {
                finalBuffer.append(' ');
            }
            finalBuffer.append(text);
        }
    }

    private String collectTranscript() {
        synchronized (finalBuffer) {
            return combineText(finalBuffer.toString(), lastPartial);
        }
    }

    private void emitPartialIfChanged(String combined) {
        if (combined == null || combined.isEmpty() || combined.equals(lastEmittedPartial)) {
            return;
        }
        lastEmittedPartial = combined;
        JSObject payload = new JSObject();
        payload.put("text", combined);
        notifyListeners("voicePartial", payload);
    }

    private JSObject buildDiag() {
        JSObject diag = new JSObject();
        diag.put("partialCount", partialCount);
        diag.put("partialMaxChars", partialMaxChars);
        diag.put("resultCount", resultCount);
        diag.put("finalChars", finalChars);
        diag.put("msStopToFinal", msStopToFinal);
        diag.put("fallbackUsed", fallbackUsed);
        diag.put("locale", activeLocale);
        diag.put("modelDir", activeModelDir);
        return diag;
    }

    private static String combineText(String a, String b) {
        String left = a == null ? "" : a.trim();
        String right = b == null ? "" : b.trim();
        if (left.isEmpty()) return right;
        if (right.isEmpty()) return left;
        return left + " " + right;
    }

    private static String extractJsonField(String jsonStr, String field) {
        if (jsonStr == null || jsonStr.trim().isEmpty()) return "";
        try {
            JSONObject obj = new JSONObject(jsonStr);
            return obj.optString(field, "").trim();
        } catch (Exception e) {
            return "";
        }
    }

    private JSObject buildResultPayload(String transcript, boolean isFinal, JSObject metrics, JSObject diag) {
        String clean = transcript == null ? "" : transcript.trim();
        JSObject obj = new JSObject();
        obj.put("transcript", clean);
        obj.put("isFinal", isFinal);
        obj.put("isEmpty", clean.isEmpty());
        obj.put("locale", activeLocale);
        if (metrics != null) {
            obj.put("metrics", metrics);
        }
        if (diag != null) {
            obj.put("diag", diag);
        }
        return obj;
    }

    private void emitState(String state) {
        JSObject obj = new JSObject();
        obj.put("state", state);
        notifyListeners("voiceState", obj);
    }

    private void emitError(String code, String message) {
        JSObject obj = new JSObject();
        obj.put("code", code);
        obj.put("message", message);
        notifyListeners("voiceError", obj);
    }

    private static void rejectTyped(PluginCall call, String code, String message) {
        call.reject(message, code);
    }
}
