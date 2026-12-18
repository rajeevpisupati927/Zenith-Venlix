package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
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

import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.LibVosk;
import org.vosk.LogLevel;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Automatic Offline-First Speech-to-Text & Offline Text-to-Speech Plugin for MedShield.
 *
 * Recognition Strategy (100% offline, never routes audio to cloud servers):
 * 1. Probes genuine Android On-Device SpeechRecognizer (`SpeechRecognizer.isOnDeviceRecognitionAvailable`
 *    + `createOnDeviceSpeechRecognizer` + API 33 `checkRecognitionSupport` for installed packs).
 * 2. When verified on-device offline language packs exist, uses `createOnDeviceSpeechRecognizer`
 *    with automatic language detection/switching across installed Telugu/Hindi/English packs (API 34+).
 * 3. Automatically falls back to bundled Vosk (`vosk-model-small-te`) if Android on-device
 *    recognition is unavailable or reports unsupported offline locale.
 * 4. Preserves offline Android TextToSpeech (`speak`, `stopSpeaking`, `ttsDone`).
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
    private static final String ENGINE_ANDROID_ON_DEVICE = "android-on-device";
    private static final String ENGINE_VOSK_OFFLINE = "vosk-offline";
    private static final String ENGINE_DUAL_AUTO = "vosk-hi+en-auto";
    private static final String DEFAULT_VOSK_LOCALE = "hi-IN";

    private static final int SAMPLE_RATE_HZ = 16000;
    private static final int CHUNK_SHORTS = 800; // 50 ms frames at 16 kHz
    private static final long FINAL_RESULT_FALLBACK_MS = 2500L;
    private static final float TTS_SPEECH_RATE = 0.92f;
    private static final float TTS_SPEECH_PITCH = 1.0f;

    /** locale -> { assets folder, unpack target folder } */
    private static final Map<String, String[]> VOSK_LOCALE_MODELS = new LinkedHashMap<>();

    static {
        VOSK_LOCALE_MODELS.put("te-IN", new String[] { "vosk-model-small-te", "vosk_model_te" });
        VOSK_LOCALE_MODELS.put("en-IN", new String[] { "vosk-model-small-en-in", "vosk_model_en_in" });
        VOSK_LOCALE_MODELS.put("hi-IN", new String[] { "vosk-model-small-hi", "vosk_model_hi" });
    }

    private static final List<String> TARGET_LOCALE_ORDER = Arrays.asList(
        "en-IN", "en-US", "hi-IN", "te-IN", "en-GB", "en", "hi", "te"
    );

    // Gentle bounded software RMS leveling for Vosk AudioRecord capture
    private static final double MIN_SPEECH_RMS = 140.0;
    private static final double TARGET_RMS = 2400.0;
    private static final double MAX_SOFT_GAIN = 3.2;

    private static final Pattern TELUGU_SCRIPT = Pattern.compile("[\\u0C00-\\u0C7F]");
    private static final Pattern DEVANAGARI_SCRIPT = Pattern.compile("[\\u0900-\\u097F]");

    private final ExecutorService captureExecutor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Object modelLock = new Object();
    private final Object stopLock = new Object();
    private final Object ttsLock = new Object();
    private final Object probeLock = new Object();
    private final AtomicLong sessionSeq = new AtomicLong(0);

    // Offline Android TTS state
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private CompletableFuture<Boolean> ttsInitFuture;

    // Bundled Vosk state (multi-model cache so hi-IN + en-IN stay warm simultaneously for Auto)
    private final Map<String, Model> loadedVoskModels = new LinkedHashMap<>();
    private final Map<String, CompletableFuture<Model>> loadingVoskFutures = new LinkedHashMap<>();
    private volatile Model model;
    private volatile String modelLocale = null;
    private volatile String loadingLocale = null;
    private volatile String modelState = "idle"; // idle | loading | ready | error | missing
    private volatile String modelError = null;
    private volatile long lastModelLoadMs = -1L;
    private CompletableFuture<Model> modelLoadingFuture;

    // Verified Android On-Device SpeechRecognizer support state
    private volatile boolean onDeviceProbeDone = false;
    private volatile boolean onDeviceServiceAvailable = false;
    private volatile boolean onDeviceOfflineVerified = false;
    private volatile List<String> installedOnDeviceLocales = Collections.emptyList();
    private volatile List<String> supportedOnDeviceLocales = Collections.emptyList();
    private volatile List<String> installedMedshieldLocales = Collections.emptyList();
    private volatile String onDeviceProbeNote = "";
    private CompletableFuture<Boolean> probeFuture;

    // Active SpeechRecognizer instance (main thread only)
    private SpeechRecognizer activeAndroidRecognizer = null;
    private final StringBuilder androidSegmentBuffer = new StringBuilder();
    private volatile boolean usingAndroidEngine = false;
    private volatile boolean usingDualAutoEngine = false;

    // Session state
    private volatile String activeEngine = ENGINE_VOSK_OFFLINE;
    private volatile String activeLocale = "auto";
    private volatile String activeModelDir = VOSK_LOCALE_MODELS.get(DEFAULT_VOSK_LOCALE)[0];
    private volatile String detectedLocale = "";
    private volatile String fallbackReason = "";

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

    // Non-PII diagnostics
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
            stopRequestedAtMs = SystemClock.elapsedRealtime();
            stopActiveCaptureInternal();
        }
    };

    @Override
    public void load() {
        LibVosk.setLogLevel(LogLevel.WARNINGS);
        audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        probeOnDeviceSupportAsync();
        if (isVoskModelBundled("hi-IN")) {
            warmupVoskModelAsync("hi-IN").whenComplete((m, err) -> {
                if (isVoskModelBundled("en-IN")) {
                    warmupVoskModelAsync("en-IN");
                }
            });
        } else if (isVoskModelBundled("en-IN")) {
            warmupVoskModelAsync("en-IN");
        } else if (isVoskModelBundled("te-IN")) {
            warmupVoskModelAsync("te-IN");
        } else {
            synchronized (modelLock) {
                modelState = "missing";
                modelError = "Bundled offline speech model (vosk-model-small-hi) is missing.";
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

    private static boolean isTargetSpeechLocale(String tag) {
        if (tag == null) return false;
        String lower = tag.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        return lower.equals("en") || lower.startsWith("en-")
            || lower.equals("hi") || lower.startsWith("hi-")
            || lower.equals("te") || lower.startsWith("te-");
    }

    private static String normalizeRequestedLocale(String raw) {
        if (raw == null) return "auto";
        String clean = raw.trim().replace('_', '-');
        if (clean.isEmpty() || "auto".equalsIgnoreCase(clean)) return "auto";
        String lower = clean.toLowerCase(Locale.ROOT);
        if ("te".equals(lower) || lower.startsWith("te-")) return "te-IN";
        if ("hi".equals(lower) || lower.startsWith("hi-")) return "hi-IN";
        if ("en-gb".equals(lower)) return "en-GB";
        if ("en-us".equals(lower)) return "en-US";
        if ("en".equals(lower) || lower.startsWith("en-")) return "en-IN";
        return "auto";
    }

    private static String localeFamily(String tag) {
        if (tag == null) return "";
        String lower = tag.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        if ("te".equals(lower) || lower.startsWith("te-")) return "te";
        if ("hi".equals(lower) || lower.startsWith("hi-")) return "hi";
        if ("en".equals(lower) || lower.startsWith("en-")) return "en";
        return lower;
    }

    private List<String> getBundledVoskLocales() {
        List<String> voskLocales = new ArrayList<>();
        for (String key : VOSK_LOCALE_MODELS.keySet()) {
            if (isVoskModelBundled(key)) {
                voskLocales.add(key);
            }
        }
        return voskLocales;
    }

    private List<String> computeAvailableLocales() {
        Set<String> merged = new LinkedHashSet<>();
        if (installedMedshieldLocales != null) {
            merged.addAll(installedMedshieldLocales);
        }
        merged.addAll(getBundledVoskLocales());
        return new ArrayList<>(merged);
    }

    private List<String> findInstalledOnDeviceMatches(String normalizedLocale) {
        if (installedMedshieldLocales == null || installedMedshieldLocales.isEmpty()) {
            return Collections.emptyList();
        }
        if ("auto".equals(normalizedLocale)) {
            return installedMedshieldLocales;
        }
        String fam = localeFamily(normalizedLocale);
        List<String> matches = new ArrayList<>();
        for (String item : installedMedshieldLocales) {
            if (item != null && item.replace('_', '-').equalsIgnoreCase(normalizedLocale)) {
                matches.add(item);
            }
        }
        for (String item : installedMedshieldLocales) {
            if (item != null && localeFamily(item).equals(fam) && !matches.contains(item)) {
                matches.add(item);
            }
        }
        return matches;
    }

    private static boolean hasLocaleFamily(List<String> locales, String family) {
        if (locales == null || family == null) return false;
        for (String item : locales) {
            if (localeFamily(item).equals(family)) return true;
        }
        return false;
    }

    private static String findFirstFamilyLocale(List<String> locales, String family) {
        if (locales == null || family == null) return null;
        for (String item : locales) {
            if (localeFamily(item).equals(family)) return item;
        }
        return null;
    }

    private String resolveVoskLocaleForRequest(String normalizedLocale) {
        if ("auto".equals(normalizedLocale)) {
            if (isVoskModelBundled("hi-IN")) return "hi-IN";
            if (isVoskModelBundled("en-IN")) return "en-IN";
            if (isVoskModelBundled(DEFAULT_VOSK_LOCALE)) return DEFAULT_VOSK_LOCALE;
            List<String> bundled = getBundledVoskLocales();
            return bundled.isEmpty() ? null : bundled.get(0);
        }
        if (isVoskModelBundled(normalizedLocale)) {
            return normalizedLocale;
        }
        String fam = localeFamily(normalizedLocale);
        for (String key : VOSK_LOCALE_MODELS.keySet()) {
            if (localeFamily(key).equals(fam) && isVoskModelBundled(key)) {
                return key;
            }
        }
        return null;
    }

    private static List<String> rankTargetLocales(List<String> installed) {
        if (installed == null || installed.isEmpty()) return Collections.emptyList();
        Set<String> picked = new LinkedHashSet<>();
        for (String pref : TARGET_LOCALE_ORDER) {
            for (String item : installed) {
                if (item != null && item.replace('_', '-').equalsIgnoreCase(pref)) {
                    picked.add(item);
                }
            }
        }
        for (String item : installed) {
            if (isTargetSpeechLocale(item)) {
                picked.add(item);
            }
        }
        return new ArrayList<>(picked);
    }

    private static List<String> readCachedOnDeviceLocales(Context ctx) {
        if (ctx == null) return Collections.emptyList();
        try {
            SharedPreferences prefs = ctx.getSharedPreferences("swasthya_voice_prefs", Context.MODE_PRIVATE);
            String raw = prefs.getString("installed_on_device_csv", "");
            if (raw == null || raw.trim().isEmpty()) return Collections.emptyList();
            List<String> out = new ArrayList<>();
            for (String p : raw.split(",")) {
                if (p != null && !p.trim().isEmpty()) out.add(p.trim());
            }
            return out;
        } catch (Exception ignored) {
            return Collections.emptyList();
        }
    }

    private static void saveCachedOnDeviceLocales(Context ctx, List<String> locales) {
        if (ctx == null || locales == null || locales.isEmpty()) return;
        try {
            SharedPreferences prefs = ctx.getSharedPreferences("swasthya_voice_prefs", Context.MODE_PRIVATE);
            prefs.edit().putString("installed_on_device_csv", String.join(",", locales)).apply();
        } catch (Exception ignored) {
        }
    }

    private CompletableFuture<Boolean> probeOnDeviceSupportAsync() {
        synchronized (probeLock) {
            if (onDeviceProbeDone) {
                return CompletableFuture.completedFuture(onDeviceOfflineVerified);
            }
            if (probeFuture != null && !probeFuture.isDone()) {
                return probeFuture;
            }
            final CompletableFuture<Boolean> future = new CompletableFuture<>();
            probeFuture = future;

            final Context ctx = getContext();
            if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                onDeviceServiceAvailable = false;
                onDeviceOfflineVerified = false;
                onDeviceProbeDone = true;
                onDeviceProbeNote = "Android < 12 does not provide SpeechRecognizer.isOnDeviceRecognitionAvailable.";
                future.complete(false);
                return future;
            }

            mainHandler.post(() -> {
                try {
                    boolean avail = SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);
                    onDeviceServiceAvailable = avail;
                    if (!avail) {
                        onDeviceOfflineVerified = false;
                        onDeviceProbeDone = true;
                        onDeviceProbeNote = "On-device SpeechRecognizer service is not available on this device.";
                        future.complete(false);
                        return;
                    }

                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                        // API 31/32 supports createOnDeviceSpeechRecognizer but lacks checkRecognitionSupport().
                        onDeviceOfflineVerified = true;
                        onDeviceProbeDone = true;
                        onDeviceProbeNote = "On-device recognizer available (API 31/32; pack list check requires API 33+).";
                        future.complete(true);
                        return;
                    }

                    final SpeechRecognizer probeRec = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx);
                    final boolean[] probeSettled = new boolean[] { false };
                    final Runnable timeoutGuard = () -> {
                        if (probeSettled[0]) return;
                        probeSettled[0] = true;
                        List<String> cached = readCachedOnDeviceLocales(ctx);
                        installedOnDeviceLocales = cached;
                        installedMedshieldLocales = rankTargetLocales(cached);
                        if (installedMedshieldLocales.isEmpty()) {
                            installedMedshieldLocales = Collections.singletonList("en-IN");
                        }
                        onDeviceOfflineVerified = true;
                        onDeviceProbeDone = true;
                        onDeviceProbeNote = "On-device service ready offline (support query timed out; using cached/default "
                            + installedMedshieldLocales + " with Vosk fallback).";
                        Log.w(TAG, "checkRecognitionSupport timed out offline; proceeding with " + installedMedshieldLocales);
                        try {
                            probeRec.destroy();
                        } catch (Exception ignored) {
                        }
                        future.complete(true);
                    };
                    mainHandler.postDelayed(timeoutGuard, 1500L);

                    Intent probeIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    probeIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    probeRec.checkRecognitionSupport(
                        probeIntent,
                        ContextCompat.getMainExecutor(ctx),
                        new RecognitionSupportCallback() {
                            @Override
                            public void onSupportResult(RecognitionSupport support) {
                                mainHandler.removeCallbacks(timeoutGuard);
                                if (probeSettled[0]) {
                                    try { probeRec.destroy(); } catch (Exception ignored) {}
                                    return;
                                }
                                probeSettled[0] = true;
                                try {
                                    List<String> installed = support.getInstalledOnDeviceLanguages();
                                    List<String> supported = support.getSupportedOnDeviceLanguages();
                                    installedOnDeviceLocales = installed != null ? new ArrayList<>(installed) : Collections.emptyList();
                                    supportedOnDeviceLocales = supported != null ? new ArrayList<>(supported) : Collections.emptyList();
                                    installedMedshieldLocales = rankTargetLocales(installedOnDeviceLocales);
                                    saveCachedOnDeviceLocales(ctx, installedOnDeviceLocales);
                                    onDeviceOfflineVerified = !installedMedshieldLocales.isEmpty();
                                    onDeviceProbeDone = true;
                                    onDeviceProbeNote = onDeviceOfflineVerified
                                        ? "Verified on-device offline packs: " + installedMedshieldLocales
                                        : "On-device service present, but zero Telugu/Hindi/English offline packs are installed ("
                                            + installedOnDeviceLocales + ").";
                                    Log.i(TAG, "On-device speech probe: installed=" + installedOnDeviceLocales
                                        + " supported=" + supportedOnDeviceLocales
                                        + " medshield=" + installedMedshieldLocales);
                                } finally {
                                    try {
                                        probeRec.destroy();
                                    } catch (Exception ignored) {
                                    }
                                    future.complete(onDeviceOfflineVerified);
                                }
                            }

                            @Override
                            public void onError(int error) {
                                mainHandler.removeCallbacks(timeoutGuard);
                                if (probeSettled[0]) {
                                    try { probeRec.destroy(); } catch (Exception ignored) {}
                                    return;
                                }
                                probeSettled[0] = true;
                                try {
                                    List<String> cached = readCachedOnDeviceLocales(ctx);
                                    if (!cached.isEmpty()) {
                                        installedOnDeviceLocales = cached;
                                        installedMedshieldLocales = rankTargetLocales(cached);
                                        onDeviceOfflineVerified = !installedMedshieldLocales.isEmpty();
                                    } else {
                                        installedMedshieldLocales = Collections.singletonList("en-IN");
                                        onDeviceOfflineVerified = true;
                                    }
                                    onDeviceProbeDone = true;
                                    onDeviceProbeNote = "checkRecognitionSupport error " + error
                                        + "; using offline fallback " + installedMedshieldLocales;
                                    Log.w(TAG, "checkRecognitionSupport failed: error=" + error + ", using " + installedMedshieldLocales);
                                } finally {
                                    try {
                                        probeRec.destroy();
                                    } catch (Exception ignored) {
                                    }
                                    future.complete(onDeviceOfflineVerified);
                                }
                            }
                        }
                    );
                } catch (Throwable t) {
                    onDeviceServiceAvailable = false;
                    onDeviceOfflineVerified = false;
                    onDeviceProbeDone = true;
                    onDeviceProbeNote = "On-device probe error: " + t.getMessage();
                    Log.w(TAG, "On-device probe exception", t);
                    future.complete(false);
                }
            });
            return future;
        }
    }

    private void closeVoskModelLocked() {
        for (Model m : loadedVoskModels.values()) {
            if (m != null) {
                try {
                    m.close();
                } catch (Exception ignored) {
                }
            }
        }
        loadedVoskModels.clear();
        model = null;
        modelLocale = null;
    }

    private CompletableFuture<Model> warmupVoskModelAsync(final String locale) {
        final String[] dirs = VOSK_LOCALE_MODELS.get(locale);
        synchronized (modelLock) {
            Model cached = loadedVoskModels.get(locale);
            if (cached != null) {
                model = cached;
                modelLocale = locale;
                modelState = "ready";
                return CompletableFuture.completedFuture(cached);
            }
            CompletableFuture<Model> inFlight = loadingVoskFutures.get(locale);
            if (inFlight != null && !inFlight.isCompletedExceptionally()) {
                return inFlight;
            }
            if (dirs == null || !isVoskModelBundled(locale)) {
                modelState = "missing";
                String folderName = dirs != null ? dirs[0] : ("vosk-model (" + locale + ")");
                modelError = "Bundled offline speech model (" + folderName + ") is missing.";
                CompletableFuture<Model> failed = new CompletableFuture<>();
                failed.completeExceptionally(new IOException(modelError));
                return failed;
            }

            modelState = "loading";
            loadingLocale = locale;
            modelError = null;
            final long t0 = SystemClock.elapsedRealtime();
            CompletableFuture<Model> future = new CompletableFuture<>();
            modelLoadingFuture = future;
            loadingVoskFutures.put(locale, future);
            StorageService.unpack(
                getContext(),
                dirs[0],
                dirs[1],
                (Model unpackedModel) -> {
                    synchronized (modelLock) {
                        // Keep hi-IN and en-IN resident together; evict any non-core 3rd model first.
                        if (loadedVoskModels.size() >= 2 && !loadedVoskModels.containsKey(locale)) {
                            String evictKey = null;
                            for (String key : loadedVoskModels.keySet()) {
                                if (!"hi-IN".equals(key) && !"en-IN".equals(key)) {
                                    evictKey = key;
                                    break;
                                }
                            }
                            if (evictKey == null) {
                                for (String key : loadedVoskModels.keySet()) {
                                    if (!key.equals(locale)) {
                                        evictKey = key;
                                        break;
                                    }
                                }
                            }
                            if (evictKey != null) {
                                Model evicted = loadedVoskModels.remove(evictKey);
                                if (evicted != null && evicted != unpackedModel) {
                                    try { evicted.close(); } catch (Exception ignored) {}
                                }
                            }
                        }
                        loadedVoskModels.put(locale, unpackedModel);
                        model = unpackedModel;
                        modelLocale = locale;
                        loadingLocale = null;
                        loadingVoskFutures.remove(locale);
                        modelState = "ready";
                        modelError = null;
                        lastModelLoadMs = SystemClock.elapsedRealtime() - t0;
                    }
                    Log.i(TAG, "Preloaded Vosk model (" + dirs[0] + ") in " + lastModelLoadMs + " ms");
                    Log.i("SwasthyaPerf", "SWASTHYA_PERF_VOICE_INIT {\"locale\":\"" + locale + "\",\"model_load_ms\":" + lastModelLoadMs + "}");
                    future.complete(unpackedModel);
                },
                (IOException exception) -> {
                    Log.e(TAG, "Failed to unpack Vosk model (" + dirs[0] + ")", exception);
                    synchronized (modelLock) {
                        modelState = "error";
                        loadingLocale = null;
                        loadingVoskFutures.remove(locale);
                        modelError = exception.getMessage() != null
                            ? exception.getMessage()
                            : ("Unable to load bundled offline speech model (" + dirs[0] + ").");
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

    private boolean isVoskModelBundled(String locale) {
        String[] dirs = VOSK_LOCALE_MODELS.get(locale);
        if (dirs == null) return false;
        try {
            String[] entries = getContext().getAssets().list(dirs[0]);
            return entries != null && entries.length > 0;
        } catch (IOException e) {
            return false;
        }
    }

    private JSArray toJsArray(List<String> items) {
        JSArray arr = new JSArray();
        if (items != null) {
            for (String item : items) arr.put(item);
        }
        return arr;
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        probeOnDeviceSupportAsync().whenComplete((verifiedOnDevice, err) -> {
            boolean hasMic = hasMicrophoneFeature();
            List<String> voskLocales = getBundledVoskLocales();
            boolean voskBundled = !voskLocales.isEmpty();
            List<String> mergedAvailable = computeAvailableLocales();
            PermissionState micState = getPermissionState("microphone");

            boolean onDeviceReady = Boolean.TRUE.equals(verifiedOnDevice);
            String preferred = onDeviceReady ? ENGINE_ANDROID_ON_DEVICE : ENGINE_VOSK_OFFLINE;

            JSObject ret = new JSObject();
            ret.put("supported", hasMic && (onDeviceReady || voskBundled));
            ret.put("hasMicrophone", hasMic);
            ret.put("modelBundled", voskBundled);
            ret.put("modelPreloaded", model != null);
            ret.put("modelState", voskBundled ? modelState : "missing");
            if (modelLocale != null) {
                ret.put("loadedVoskLocale", modelLocale);
            }
            if (modelError != null) {
                ret.put("modelError", modelError);
            }
            if (lastModelLoadMs >= 0) {
                ret.put("modelLoadMs", lastModelLoadMs);
            }
            ret.put("permissionState", micState.toString().toLowerCase());
            ret.put("locale", "auto");
            ret.put("engine", preferred);
            ret.put("preferredEngine", preferred);
            ret.put("onDeviceAvailable", onDeviceServiceAvailable);
            ret.put("offlineVerified", onDeviceReady || voskBundled);
            ret.put("installedOnDeviceLocales", toJsArray(installedOnDeviceLocales));
            ret.put("installedMedshieldLocales", toJsArray(installedMedshieldLocales));
            ret.put("supportedOnDeviceLocales", toJsArray(supportedOnDeviceLocales));
            ret.put("bundledVoskLocales", toJsArray(voskLocales));
            ret.put("availableLocales", toJsArray(mergedAvailable));
            ret.put("probeNote", onDeviceProbeNote);
            String defaultDir = VOSK_LOCALE_MODELS.containsKey(DEFAULT_VOSK_LOCALE)
                ? VOSK_LOCALE_MODELS.get(DEFAULT_VOSK_LOCALE)[0]
                : "vosk-model-small-te";
            ret.put("modelDir", onDeviceReady ? "android-on-device" : defaultDir);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void preloadModel(PluginCall call) {
        String requested = normalizeRequestedLocale(call.getString("locale", DEFAULT_VOSK_LOCALE));
        probeOnDeviceSupportAsync().whenComplete((onDeviceReady, probeErr) -> {
            if ("auto".equals(requested) && isVoskModelBundled("hi-IN") && isVoskModelBundled("en-IN")) {
                CompletableFuture.allOf(
                    warmupVoskModelAsync("hi-IN"),
                    warmupVoskModelAsync("en-IN")
                ).whenComplete((unused, err) -> {
                    if (err != null) {
                        rejectTyped(call, "model_missing", modelError != null ? modelError : "Auto model preload failed.");
                        return;
                    }
                    JSObject ok = new JSObject();
                    ok.put("ready", true);
                    ok.put("locale", "auto");
                    ok.put("engine", ENGINE_DUAL_AUTO);
                    ok.put("modelLoadMs", lastModelLoadMs);
                    call.resolve(ok);
                });
                return;
            }
            List<String> onDeviceMatches = "auto".equals(requested)
                ? Collections.emptyList()
                : findInstalledOnDeviceMatches(requested);
            String targetVosk = resolveVoskLocaleForRequest(requested);

            // Keep any currently loaded Vosk model (te/hi) warm if Android on-device already handles this locale.
            if (!onDeviceMatches.isEmpty() && !"te-IN".equals(requested) && (targetVosk == null || !"hi-IN".equals(requested))) {
                JSObject ok = new JSObject();
                ok.put("ready", true);
                ok.put("locale", onDeviceMatches.get(0));
                ok.put("engine", ENGINE_ANDROID_ON_DEVICE);
                ok.put("modelLoadMs", Math.max(0L, lastModelLoadMs));
                call.resolve(ok);
                return;
            }

            if (targetVosk == null) {
                if (!onDeviceMatches.isEmpty()) {
                    JSObject ok = new JSObject();
                    ok.put("ready", true);
                    ok.put("locale", onDeviceMatches.get(0));
                    ok.put("engine", ENGINE_ANDROID_ON_DEVICE);
                    ok.put("modelLoadMs", Math.max(0L, lastModelLoadMs));
                    call.resolve(ok);
                    return;
                }
                rejectTyped(call, "model_missing", "No bundled offline speech model found for " + requested + ".");
                return;
            }

            warmupVoskModelAsync(targetVosk).whenComplete((loaded, err) -> {
                if (err != null || loaded == null) {
                    rejectTyped(call, "model_missing", modelError != null ? modelError : "Model preload failed.");
                    return;
                }
                JSObject ok = new JSObject();
                ok.put("ready", true);
                ok.put("locale", targetVosk);
                ok.put("engine", ENGINE_VOSK_OFFLINE);
                ok.put("modelLoadMs", lastModelLoadMs);
                call.resolve(ok);
            });
        });
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (!hasMicrophoneFeature()) {
            rejectTyped(call, "device_unsupported", "This device does not have a supported microphone.");
            return;
        }
        if (isListening || isPreparing) {
            rejectTyped(call, "already_listening", "Offline voice recognition is already active.");
            return;
        }
        stopTtsPlaybackQuietly();

        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("microphone", call, "handleMicrophonePermission");
            return;
        }

        beginAutoOfflineRecognition(call);
    }

    @PermissionCallback
    private void handleMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            rejectTyped(
                call,
                "permission_denied",
                "Microphone permission is required for offline voice input. You can still type manually."
            );
            return;
        }
        beginAutoOfflineRecognition(call);
    }

    private void resetSessionState(long sessionId) {
        activeSessionId = sessionId;
        sessionStartMs = SystemClock.elapsedRealtime();
        stopRequestedAtMs = -1L;
        partialCount = 0;
        partialMaxChars = 0;
        resultCount = 0;
        finalChars = 0;
        msStopToFinal = -1L;
        fallbackUsed = false;
        detectedLocale = "";
        fallbackReason = "";
        usingAndroidEngine = false;
        usingDualAutoEngine = false;
        synchronized (androidSegmentBuffer) {
            androidSegmentBuffer.setLength(0);
        }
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
    }

    private void beginAutoOfflineRecognition(PluginCall call) {
        final long sessionId = sessionSeq.incrementAndGet();
        final String requestedLocale = normalizeRequestedLocale(call.getString("locale", "auto"));
        isPreparing = true;
        cancelled = false;
        stopRequested = false;
        resetSessionState(sessionId);

        probeOnDeviceSupportAsync().whenComplete((onDeviceReady, err) -> {
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                isPreparing = false;
                emitState("stopped");
                call.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }

            if (!"auto".equals(requestedLocale)) {
                List<String> onDeviceMatches = findInstalledOnDeviceMatches(requestedLocale);
                String voskMatch = resolveVoskLocaleForRequest(requestedLocale);
                if (!onDeviceMatches.isEmpty()) {
                    startAndroidOnDeviceRecognition(call, sessionId, onDeviceMatches, requestedLocale);
                    return;
                }
                if (voskMatch != null) {
                    fallbackReason = "requested_" + requestedLocale + "_using_vosk_" + voskMatch;
                    beginVoskFallback(call, sessionId, voskMatch);
                    return;
                }
                if (Boolean.TRUE.equals(onDeviceReady) && "en".equals(localeFamily(requestedLocale))) {
                    startAndroidOnDeviceRecognition(call, sessionId, installedMedshieldLocales, requestedLocale);
                    return;
                }
                isPreparing = false;
                String msg = "Offline speech pack for " + requestedLocale + " is not installed on this device.";
                emitError("recognition_error", msg);
                rejectTyped(call, "recognition_error", msg);
                return;
            }

            boolean hasOnDeviceEn = hasLocaleFamily(installedMedshieldLocales, "en");
            boolean hasOnDeviceHi = hasLocaleFamily(installedMedshieldLocales, "hi");

            if (Boolean.TRUE.equals(onDeviceReady) && hasOnDeviceEn && hasOnDeviceHi) {
                startAndroidOnDeviceRecognition(call, sessionId, installedMedshieldLocales, "auto");
                return;
            }

            if (isVoskModelBundled("hi-IN") && isVoskModelBundled("en-IN")) {
                beginDualVoskEnHiAutoRecognition(call, sessionId);
                return;
            }

            if (isVoskModelBundled("hi-IN")) {
                fallbackReason = "auto_vosk_hi";
                beginVoskFallback(call, sessionId, "hi-IN");
                return;
            }

            if (Boolean.TRUE.equals(onDeviceReady)) {
                List<String> targets = !installedMedshieldLocales.isEmpty()
                    ? installedMedshieldLocales
                    : Arrays.asList("en-IN", "hi-IN", "te-IN");
                startAndroidOnDeviceRecognition(call, sessionId, targets, "auto");
            } else {
                fallbackReason = onDeviceProbeNote.isEmpty() ? "on_device_unavailable" : onDeviceProbeNote;
                String voskAuto = resolveVoskLocaleForRequest("auto");
                beginVoskFallback(call, sessionId, voskAuto != null ? voskAuto : DEFAULT_VOSK_LOCALE);
            }
        });
    }

    private void startAndroidOnDeviceRecognition(
        PluginCall startCall,
        long sessionId,
        List<String> candidateLocales,
        String requestedLocale
    ) {
        final Context ctx = getContext();
        final String voskFallbackLocale = resolveVoskLocaleForRequest(requestedLocale);
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            fallbackReason = "sdk_below_31";
            beginVoskFallback(
                startCall,
                sessionId,
                voskFallbackLocale != null ? voskFallbackLocale : DEFAULT_VOSK_LOCALE
            );
            return;
        }

        mainHandler.post(() -> {
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                isPreparing = false;
                emitState("stopped");
                startCall.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }
            try {
                destroyAndroidRecognizerOnMainLocked();
                SpeechRecognizer rec = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx);
                activeAndroidRecognizer = rec;
                usingAndroidEngine = true;
                activeEngine = ENGINE_ANDROID_ON_DEVICE;
                List<String> targetLocales = (candidateLocales != null && !candidateLocales.isEmpty())
                    ? candidateLocales
                    : (!installedMedshieldLocales.isEmpty()
                        ? installedMedshieldLocales
                        : Arrays.asList("en-IN", "hi-IN", "te-IN"));
                String primaryLocale = targetLocales.get(0);
                activeLocale = primaryLocale;
                activeModelDir = "android-on-device:" + String.join(",", targetLocales);

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, primaryLocale);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 3500L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2200L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 2500L);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && targetLocales.size() > 1) {
                    ArrayList<String> allowed = new ArrayList<>(targetLocales);
                    intent.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION, true);
                    intent.putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES, allowed);
                    intent.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_SWITCH, RecognizerIntent.LANGUAGE_SWITCH_BALANCED);
                    intent.putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES, allowed);
                }

                final long startReqMs = SystemClock.elapsedRealtime();
                final boolean[] startResolved = new boolean[] { false };
                final long[] firstPartialMs = new long[] { -1L };

                rec.setRecognitionListener(new RecognitionListener() {
                    @Override
                    public void onReadyForSpeech(Bundle params) {
                        if (sessionSeq.get() != sessionId || cancelled) return;
                        long micInitMs = SystemClock.elapsedRealtime() - startReqMs;
                        isPreparing = false;
                        isListening = true;
                        emitState("listening");
                        if (!startResolved[0]) {
                            startResolved[0] = true;
                            JSObject ok = new JSObject();
                            ok.put("started", true);
                            ok.put("locale", activeLocale);
                            ok.put("engine", ENGINE_ANDROID_ON_DEVICE);
                            ok.put("micInitMs", micInitMs);
                            startCall.resolve(ok);
                        }
                    }

                    @Override
                    public void onBeginningOfSpeech() {}

                    @Override
                    public void onRmsChanged(float rmsdB) {}

                    @Override
                    public void onBufferReceived(byte[] buffer) {}

                    @Override
                    public void onEndOfSpeech() {
                        if (sessionSeq.get() != sessionId || cancelled) return;
                        if (stopRequestedAtMs < 0L) {
                            stopRequestedAtMs = SystemClock.elapsedRealtime();
                        }
                    }

                    @Override
                    public void onLanguageDetection(Bundle results) {
                        if (sessionSeq.get() != sessionId || results == null) return;
                        String det = results.getString(SpeechRecognizer.DETECTED_LANGUAGE, "");
                        if (det != null && !det.trim().isEmpty()) {
                            detectedLocale = det.trim();
                            activeLocale = detectedLocale;
                            Log.i(TAG, "onDevice onLanguageDetection: " + detectedLocale);
                        }
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        if (sessionSeq.get() != sessionId || cancelled || partialResults == null) return;
                        ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list == null || list.isEmpty()) return;
                        String partial = list.get(0) == null ? "" : list.get(0).trim();
                        if (partial.isEmpty()) return;
                        partialCount++;
                        if (partial.length() > partialMaxChars) partialMaxChars = partial.length();
                        if (firstPartialMs[0] < 0) firstPartialMs[0] = SystemClock.elapsedRealtime() - startReqMs;
                        lastPartial = partial;
                        String combined;
                        synchronized (androidSegmentBuffer) {
                            combined = combineText(androidSegmentBuffer.toString(), partial);
                        }
                        emitPartialIfChanged(combined);
                    }

                    @Override
                    public void onSegmentResults(Bundle segmentResults) {
                        if (sessionSeq.get() != sessionId || cancelled || segmentResults == null) return;
                        ArrayList<String> list = segmentResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list == null || list.isEmpty()) return;
                        String seg = list.get(0) == null ? "" : list.get(0).trim();
                        if (!seg.isEmpty()) {
                            resultCount++;
                            synchronized (androidSegmentBuffer) {
                                if (androidSegmentBuffer.length() > 0) androidSegmentBuffer.append(' ');
                                androidSegmentBuffer.append(seg);
                            }
                            lastPartial = "";
                            emitPartialIfChanged(collectAndroidTranscript());
                        }
                    }

                    @Override
                    public void onEndOfSegmentedSession() {
                        if (sessionSeq.get() != sessionId || cancelled) return;
                        finalizeAndroidSuccess(sessionId, collectAndroidTranscript(), firstPartialMs[0]);
                    }

                    @Override
                    public void onResults(Bundle results) {
                        if (sessionSeq.get() != sessionId || cancelled) return;
                        String best = "";
                        if (results != null) {
                            ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (list != null && !list.isEmpty() && list.get(0) != null) {
                                best = list.get(0).trim();
                            }
                            String det = results.getString(SpeechRecognizer.DETECTED_LANGUAGE, "");
                            if (det != null && !det.trim().isEmpty()) {
                                detectedLocale = det.trim();
                                activeLocale = detectedLocale;
                            }
                        }
                        if (!best.isEmpty()) {
                            resultCount++;
                        }
                        String combined = !best.isEmpty()
                            ? combineText(collectAndroidSegmentsOnly(), best)
                            : collectAndroidTranscript();
                        finalizeAndroidSuccess(sessionId, combined, firstPartialMs[0]);
                    }

                    @Override
                    public void onError(int error) {
                        if (sessionSeq.get() != sessionId || cancelled) return;
                        String partialFallback = collectAndroidTranscript();
                        boolean canFallbackToVosk = partialFallback.isEmpty()
                            && voskFallbackLocale != null
                            && isVoskModelBundled(voskFallbackLocale)
                            && (error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED
                                || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE
                                || error == SpeechRecognizer.ERROR_CANNOT_CHECK_SUPPORT
                                || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                                || error == SpeechRecognizer.ERROR_CLIENT
                                || error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED);
                        destroyAndroidRecognizerOnMainLocked();
                        usingAndroidEngine = false;
                        isPreparing = false;
                        isListening = false;

                        if (canFallbackToVosk) {
                            fallbackReason = "on_device_error_" + error;
                            Log.w(TAG, "Android on-device SpeechRecognizer failed (" + error + "), switching cleanly to offline Vosk fallback (" + voskFallbackLocale + ").");
                            if (!startResolved[0]) {
                                beginVoskFallback(startCall, sessionId, voskFallbackLocale);
                            } else {
                                // Start Vosk silently only on initial start failure; after startCall resolved, report cleanly
                                rejectAfterStartOrFallback(sessionId, error, startResolved[0], startCall);
                            }
                            return;
                        }

                        if (!partialFallback.isEmpty()) {
                            fallbackUsed = true;
                            finalizeAndroidSuccess(sessionId, partialFallback, firstPartialMs[0]);
                            return;
                        }

                        cancelFinalResultFallback();
                        String msg = describeSpeechError(error);
                        Log.w(TAG, "Android on-device SpeechRecognizer error=" + error + ": " + msg);
                        emitError("recognition_error", msg);
                        if (!startResolved[0]) {
                            startResolved[0] = true;
                            rejectTyped(startCall, "recognition_error", msg);
                        } else {
                            emitState("stopped");
                            PluginCall pending = takePendingStopForSession(sessionId);
                            if (pending != null) {
                                pending.resolve(buildResultPayload("", true, null, buildDiag()));
                            }
                        }
                    }

                    @Override
                    public void onEvent(int eventType, Bundle params) {}
                });

                rec.startListening(intent);
                Log.i(TAG, "Started Android on-device SpeechRecognizer session #" + sessionId
                    + " primary=" + primaryLocale + " allowed=" + targetLocales);
            } catch (Throwable t) {
                destroyAndroidRecognizerOnMainLocked();
                usingAndroidEngine = false;
                fallbackReason = "on_device_start_exception:" + t.getMessage();
                Log.w(TAG, "Failed starting Android on-device SpeechRecognizer, falling back to Vosk", t);
                if (voskFallbackLocale != null && isVoskModelBundled(voskFallbackLocale)) {
                    beginVoskFallback(startCall, sessionId, voskFallbackLocale);
                } else {
                    isPreparing = false;
                    String msg = "Unable to start on-device speech recognition for " + requestedLocale + ".";
                    emitError("recognition_error", msg);
                    rejectTyped(startCall, "recognition_error", msg);
                }
            }
        });
    }

    private void rejectAfterStartOrFallback(long sessionId, int error, boolean startResolved, PluginCall startCall) {
        cancelFinalResultFallback();
        String msg = describeSpeechError(error);
        emitError("recognition_error", msg);
        emitState("stopped");
        PluginCall pending = takePendingStopForSession(sessionId);
        if (pending != null) {
            rejectTyped(pending, "recognition_error", msg);
        }
    }

    private void finalizeAndroidSuccess(long sessionId, String fullTranscript, long firstPartialMs) {
        long finalAtMs = SystemClock.elapsedRealtime();
        String clean = fullTranscript == null ? "" : fullTranscript.trim();
        finalChars = clean.length();
        msStopToFinal = stopRequestedAtMs >= 0L ? Math.max(0L, finalAtMs - stopRequestedAtMs) : 0L;
        destroyAndroidRecognizerOnMainLocked();
        usingAndroidEngine = false;

        JSObject metrics = new JSObject();
        metrics.put("firstPartialMs", firstPartialMs);
        metrics.put("stopFlushMs", msStopToFinal);
        resolvePendingStop(sessionId, clean, metrics);
    }

    private String collectAndroidSegmentsOnly() {
        synchronized (androidSegmentBuffer) {
            return androidSegmentBuffer.toString().trim();
        }
    }

    private String collectAndroidTranscript() {
        synchronized (androidSegmentBuffer) {
            return combineText(androidSegmentBuffer.toString(), lastPartial);
        }
    }

    private void destroyAndroidRecognizerOnMainLocked() {
        SpeechRecognizer rec = activeAndroidRecognizer;
        activeAndroidRecognizer = null;
        if (rec != null) {
            try {
                rec.cancel();
            } catch (Exception ignored) {
            }
            try {
                rec.destroy();
            } catch (Exception ignored) {
            }
        }
    }

    private static String describeSpeechError(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "No speech detected offline. Please speak clearly closer to the mic and try again.";
            case SpeechRecognizer.ERROR_AUDIO:
                return "Microphone audio capture failed on device.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Microphone permission is required for offline voice input.";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                return "Selected offline speech language pack is unavailable on this device.";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "Offline speech pack is unavailable without internet on this device.";
            default:
                return "Offline speech recognition error (code " + error + ").";
        }
    }

    private static int countWords(String text) {
        if (text == null) return 0;
        String trimmed = text.trim();
        if (trimmed.isEmpty()) return 0;
        return trimmed.split("\\s+").length;
    }

    private static String pickStrongerPreview(String hiText, String enText) {
        String hi = hiText == null ? "" : hiText.trim();
        String en = enText == null ? "" : enText.trim();
        if (hi.isEmpty()) return en;
        if (en.isEmpty()) return hi;
        return countWords(hi) > countWords(en) ? hi : en;
    }

    static final class VoskWordStats {
        final String text;
        final int wordCount;
        final double confSum;

        VoskWordStats(String text, int wordCount, double confSum) {
            this.text = text;
            this.wordCount = wordCount;
            this.confSum = confSum;
        }
    }

    static VoskWordStats parseVoskWordResult(String jsonStr) {
        if (jsonStr == null || jsonStr.trim().isEmpty()) {
            return new VoskWordStats("", 0, 0.0);
        }
        try {
            JSONObject obj = new JSONObject(jsonStr);
            String text = obj.optString("text", "").trim();
            JSONArray words = obj.optJSONArray("result");
            int cnt = 0;
            double sum = 0.0;
            if (words != null) {
                for (int i = 0; i < words.length(); i++) {
                    JSONObject w = words.optJSONObject(i);
                    if (w == null) continue;
                    String token = w.optString("word", "").trim();
                    if ("[unk]".equals(token) || token.isEmpty()) continue;
                    double conf = w.optDouble("conf", -1.0);
                    if (conf >= 0.0) {
                        cnt++;
                        sum += Math.min(1.0, Math.max(0.0, conf));
                    }
                }
            }
            if (cnt == 0 && !text.isEmpty()) {
                cnt = countWords(text);
                sum = 0.65 * cnt;
            }
            return new VoskWordStats(text, cnt, sum);
        } catch (Exception e) {
            return new VoskWordStats("", 0, 0.0);
        }
    }

    static final class DualAutoChoice {
        final String transcript;
        final String locale;
        final String engine;

        DualAutoChoice(String transcript, String locale, String engine) {
            this.transcript = transcript;
            this.locale = locale;
            this.engine = engine;
        }
    }

    static DualAutoChoice selectDualAutoWinner(
        String hiText,
        int hiWords,
        double hiMeanConf,
        String enText,
        int enWords,
        double enMeanConf,
        String enLocale
    ) {
        String hi = hiText == null ? "" : hiText.trim();
        String en = enText == null ? "" : enText.trim();
        if (hi.isEmpty() && en.isEmpty()) {
            return new DualAutoChoice("", "auto", ENGINE_DUAL_AUTO);
        }
        if (hi.isEmpty()) {
            return new DualAutoChoice(en, enLocale != null ? enLocale : "en-GB", ENGINE_ANDROID_ON_DEVICE);
        }
        if (en.isEmpty()) {
            return new DualAutoChoice(hi, "hi-IN", ENGINE_VOSK_OFFLINE);
        }

        double hiEffConf = hiMeanConf > 0.0 ? hiMeanConf : 0.60;
        double enEffConf = enMeanConf >= 0.0 ? enMeanConf : 0.72;
        int hiToks = Math.max(hiWords, countWords(hi));
        int enToks = Math.max(enWords, countWords(en));

        // Strong acoustic advantage checks before general score comparison.
        if (hiEffConf >= 0.75 && hiToks >= 2 && enMeanConf >= 0.0 && enMeanConf < 0.70) {
            return new DualAutoChoice(hi, "hi-IN", ENGINE_VOSK_OFFLINE);
        }
        if (enEffConf >= 0.80 && hiEffConf < 0.65) {
            return new DualAutoChoice(en, enLocale != null ? enLocale : "en-GB", ENGINE_ANDROID_ON_DEVICE);
        }

        double hiScore = hiEffConf * Math.sqrt(Math.max(1, hiToks));
        double enScore = enEffConf * Math.sqrt(Math.max(1, enToks));
        if (hiScore >= enScore) {
            return new DualAutoChoice(hi, "hi-IN", ENGINE_VOSK_OFFLINE);
        }
        return new DualAutoChoice(en, enLocale != null ? enLocale : "en-GB", ENGINE_ANDROID_ON_DEVICE);
    }

    private void beginDualVoskEnHiAutoRecognition(
        final PluginCall call,
        final long sessionId
    ) {
        activeEngine = ENGINE_DUAL_AUTO;
        activeLocale = "auto";
        activeModelDir = "vosk-model-small-hi+vosk-model-small-en-in";
        detectedLocale = "";
        usingAndroidEngine = false;
        usingDualAutoEngine = true;

        Model readyHiModel;
        Model readyEnModel;
        synchronized (modelLock) {
            readyHiModel = loadedVoskModels.get("hi-IN");
            readyEnModel = loadedVoskModels.get("en-IN");
        }
        if (readyHiModel != null && readyEnModel != null) {
            startDualVoskCaptureWorker(readyHiModel, readyEnModel, call, sessionId);
            return;
        }

        emitState("loading_model");
        CompletableFuture<Model> hiFut = warmupVoskModelAsync("hi-IN");
        CompletableFuture<Model> enFut = warmupVoskModelAsync("en-IN");
        CompletableFuture.allOf(hiFut, enFut).whenComplete((unused, throwable) -> {
            Model hiLoaded;
            Model enLoaded;
            synchronized (modelLock) {
                hiLoaded = loadedVoskModels.get("hi-IN");
                enLoaded = loadedVoskModels.get("en-IN");
            }
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                usingDualAutoEngine = false;
                isPreparing = false;
                emitState("stopped");
                call.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }
            if (hiLoaded != null && enLoaded != null && throwable == null) {
                startDualVoskCaptureWorker(hiLoaded, enLoaded, call, sessionId);
                return;
            }
            usingDualAutoEngine = false;
            if (hiLoaded != null) {
                fallbackReason = "dual_auto_en_model_failed_using_hi";
                startVoskCaptureWorker(hiLoaded, call, sessionId, "hi-IN");
            } else if (enLoaded != null) {
                fallbackReason = "dual_auto_hi_model_failed_using_en";
                startVoskCaptureWorker(enLoaded, call, sessionId, "en-IN");
            } else {
                isPreparing = false;
                String msg = modelError != null ? modelError : "Unable to load bundled offline speech models (Hindi/English).";
                emitError("model_missing", msg);
                rejectTyped(call, "model_missing", msg);
            }
        });
    }

    @SuppressLint("MissingPermission")
    private void startDualVoskCaptureWorker(
        final Model hiModel,
        final Model enModel,
        final PluginCall startCall,
        final long sessionId
    ) {
        final CountDownLatch doneLatch = new CountDownLatch(1);
        captureDoneLatch = doneLatch;
        final long startReqMs = SystemClock.elapsedRealtime();

        captureExecutor.execute(() -> {
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                usingDualAutoEngine = false;
                isPreparing = false;
                doneLatch.countDown();
                emitState("stopped");
                startCall.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }

            AudioRecord recorder = null;
            Recognizer hiRecognizer = null;
            Recognizer enRecognizer = null;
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
                if (minBuf <= 0) minBuf = CHUNK_SHORTS * 4;
                recorder = createBestAudioRecord(minBuf);
                if (recorder == null) {
                    throw new IOException("Microphone could not initialize (already in use or unsupported).");
                }
                activeRecorder = recorder;

                hiRecognizer = new Recognizer(hiModel, (float) SAMPLE_RATE_HZ);
                enRecognizer = new Recognizer(enModel, (float) SAMPLE_RATE_HZ);
                try {
                    hiRecognizer.setWords(true);
                    hiRecognizer.setEndpointerDelays(5.0f, 1.2f, 25.0f);
                } catch (Throwable ignored) {
                }
                try {
                    enRecognizer.setWords(true);
                    enRecognizer.setEndpointerDelays(5.0f, 1.2f, 25.0f);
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
                Log.i(
                    "SwasthyaPerf",
                    "SWASTHYA_PERF_VOICE_START {\"engine\":\"" + ENGINE_DUAL_AUTO + "\",\"mic_init_ms\":" + micInitMs + ",\"model_load_ms\":" + lastModelLoadMs + "}"
                );
                isPreparing = false;
                isListening = true;
                emitState("listening");

                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", "auto");
                ok.put("engine", ENGINE_DUAL_AUTO);
                ok.put("micInitMs", micInitMs);
                ok.put("modelLoadMs", lastModelLoadMs);
                startCall.resolve(ok);
                resolvedStart = true;

                short[] pcmBuf = new short[CHUNK_SHORTS];
                double hiConfSum = 0.0;
                int hiConfWords = 0;
                double enConfSum = 0.0;
                int enConfWords = 0;
                String enLivePartial = "";

                while (!stopRequested && !cancelled && sessionSeq.get() == sessionId) {
                    int readShorts = recorder.read(pcmBuf, 0, pcmBuf.length);
                    if (readShorts < 0) {
                        if (stopRequested || cancelled) break;
                        throw new IOException("AudioRecord.read error code " + readShorts);
                    }
                    if (readShorts == 0) continue;
                    framesRead++;
                    smoothGain = applySoftRmsGain(pcmBuf, readShorts, smoothGain);

                    long elapsedMs = SystemClock.elapsedRealtime() - sessionStartMs;
                    boolean previewDirty = false;

                    if (hiRecognizer.acceptWaveForm(pcmBuf, readShorts)) {
                        VoskWordStats stats = parseVoskWordResult(hiRecognizer.getResult());
                        if (!stats.text.isEmpty()) {
                            resultCount++;
                            appendFinalSegment(stats.text);
                            hiConfWords += stats.wordCount;
                            hiConfSum += stats.confSum;
                            lastPartial = "";
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            previewDirty = true;
                        }
                    } else {
                        String p = extractJsonField(hiRecognizer.getPartialResult(), "partial");
                        if (!p.isEmpty()) {
                            partialCount++;
                            if (p.length() > partialMaxChars) partialMaxChars = p.length();
                            lastPartial = p;
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            previewDirty = true;
                        }
                    }

                    if (enRecognizer.acceptWaveForm(pcmBuf, readShorts)) {
                        VoskWordStats stats = parseVoskWordResult(enRecognizer.getResult());
                        if (!stats.text.isEmpty()) {
                            resultCount++;
                            synchronized (androidSegmentBuffer) {
                                if (androidSegmentBuffer.length() > 0) androidSegmentBuffer.append(' ');
                                androidSegmentBuffer.append(stats.text);
                            }
                            enConfWords += stats.wordCount;
                            enConfSum += stats.confSum;
                            enLivePartial = "";
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            previewDirty = true;
                        }
                    } else {
                        String p = extractJsonField(enRecognizer.getPartialResult(), "partial");
                        if (!p.isEmpty()) {
                            partialCount++;
                            if (p.length() > partialMaxChars) partialMaxChars = p.length();
                            enLivePartial = p;
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            previewDirty = true;
                        }
                    }

                    if (previewDirty) {
                        String hiLive = collectVoskTranscript();
                        String enLive = combineText(collectAndroidSegmentsOnly(), enLivePartial);
                        emitPartialIfChanged(pickStrongerPreview(hiLive, enLive));
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {
                }

                if (!cancelled && sessionSeq.get() == sessionId) {
                    short[] silenceFlush = new short[CHUNK_SHORTS];
                    for (int k = 0; k < 8; k++) {
                        hiRecognizer.acceptWaveForm(silenceFlush, silenceFlush.length);
                        enRecognizer.acceptWaveForm(silenceFlush, silenceFlush.length);
                    }

                    VoskWordStats hiTail = parseVoskWordResult(hiRecognizer.getFinalResult());
                    if (!hiTail.text.isEmpty()) {
                        appendFinalSegment(hiTail.text);
                        hiConfWords += hiTail.wordCount;
                        hiConfSum += hiTail.confSum;
                    }
                    lastPartial = "";

                    VoskWordStats enTail = parseVoskWordResult(enRecognizer.getFinalResult());
                    if (!enTail.text.isEmpty()) {
                        synchronized (androidSegmentBuffer) {
                            if (androidSegmentBuffer.length() > 0) androidSegmentBuffer.append(' ');
                            androidSegmentBuffer.append(enTail.text);
                        }
                        enConfWords += enTail.wordCount;
                        enConfSum += enTail.confSum;
                    }

                    String hiFinal = collectVoskTranscript();
                    String enFinal = collectAndroidSegmentsOnly();
                    double hiMeanConf = hiConfWords > 0 ? (hiConfSum / hiConfWords) : 0.0;
                    double enMeanConf = enConfWords > 0 ? (enConfSum / enConfWords) : 0.0;

                    DualAutoChoice winner = selectDualAutoWinner(
                        hiFinal,
                        hiConfWords,
                        hiMeanConf,
                        enFinal,
                        enConfWords,
                        enMeanConf,
                        "en-IN"
                    );
                    Log.i(
                        TAG,
                        "Dual Vosk Auto arbitration: chosen=" + winner.locale
                            + " hiWords=" + countWords(hiFinal) + " hiConf=" + String.format(Locale.US, "%.3f", hiMeanConf)
                            + " enWords=" + countWords(enFinal) + " enConf=" + String.format(Locale.US, "%.3f", enMeanConf)
                    );

                    activeEngine = winner.engine;
                    detectedLocale = winner.locale;
                    activeLocale = winner.locale;
                    long finalAtMs = SystemClock.elapsedRealtime();
                    finalChars = winner.transcript.length();
                    msStopToFinal = stopRequestedAtMs >= 0L ? Math.max(0L, finalAtMs - stopRequestedAtMs) : 0L;

                    JSObject metrics = new JSObject();
                    metrics.put("micInitMs", micInitMs);
                    metrics.put("modelLoadMs", lastModelLoadMs);
                    metrics.put("firstPartialMs", firstPartialMs);
                    metrics.put("framesRead", framesRead);
                    if (stopRequestedAtMs >= 0L) {
                        metrics.put("stopFlushMs", msStopToFinal);
                    }
                    usingDualAutoEngine = false;
                    resolvePendingStop(sessionId, winner.transcript, metrics);
                }
            } catch (Exception e) {
                cancelFinalResultFallback();
                usingDualAutoEngine = false;
                isPreparing = false;
                isListening = false;
                Log.e(TAG, "Dual Vosk Auto capture error on session #" + sessionId, e);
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
                usingDualAutoEngine = false;
                activeRecorder = null;
                abandonTransientAudioFocus();
                if (recorder != null) {
                    try {
                        if (recorder.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) recorder.stop();
                    } catch (Exception ignored) {
                    }
                    try {
                        recorder.release();
                    } catch (Exception ignored) {
                    }
                }
                if (hiRecognizer != null) {
                    try {
                        hiRecognizer.close();
                    } catch (Exception ignored) {
                    }
                }
                if (enRecognizer != null) {
                    try {
                        enRecognizer.close();
                    } catch (Exception ignored) {
                    }
                }
                doneLatch.countDown();
            }
        });
    }

    private void beginVoskFallback(PluginCall call, final long sessionId, final String targetLocale) {
        final String resolvedLocale = (targetLocale != null && VOSK_LOCALE_MODELS.containsKey(targetLocale))
            ? targetLocale
            : DEFAULT_VOSK_LOCALE;
        final String[] modelPair = VOSK_LOCALE_MODELS.get(resolvedLocale);
        if (modelPair == null || !isVoskModelBundled(resolvedLocale)) {
            isPreparing = false;
            String msg = "No on-device offline speech pack is installed and bundled Vosk model ("
                + (modelPair != null ? modelPair[0] : resolvedLocale) + ") is missing.";
            emitError("model_missing", msg);
            rejectTyped(call, "model_missing", msg);
            return;
        }

        activeEngine = ENGINE_VOSK_OFFLINE;
        activeLocale = resolvedLocale;
        activeModelDir = modelPair[0];
        detectedLocale = resolvedLocale;
        usingAndroidEngine = false;

        Model readyModel;
        synchronized (modelLock) {
            readyModel = loadedVoskModels.get(resolvedLocale);
        }
        if (readyModel != null) {
            startVoskCaptureWorker(readyModel, call, sessionId, resolvedLocale);
            return;
        }

        emitState("loading_model");
        warmupVoskModelAsync(resolvedLocale).whenComplete((loadedModel, throwable) -> {
            if (throwable != null || loadedModel == null) {
                isPreparing = false;
                String msg = modelError != null ? modelError : ("Unable to load bundled offline speech model (" + modelPair[0] + ").");
                emitError("model_missing", msg);
                rejectTyped(call, "model_missing", msg);
                return;
            }
            if (cancelled || stopRequested || sessionSeq.get() != sessionId) {
                isPreparing = false;
                emitState("stopped");
                call.resolve(buildResultPayload("", true, null, buildDiag()));
                return;
            }
            startVoskCaptureWorker(loadedModel, call, sessionId, resolvedLocale);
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

    private void startVoskCaptureWorker(
        final Model loadedModel,
        final PluginCall startCall,
        final long sessionId,
        final String voskLocale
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
                if (minBuf <= 0) minBuf = CHUNK_SHORTS * 4;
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
                Log.i(
                    "SwasthyaPerf",
                    "SWASTHYA_PERF_VOICE_START {\"engine\":\"vosk-offline\",\"mic_init_ms\":" + micInitMs + ",\"model_load_ms\":" + lastModelLoadMs + "}"
                );
                isPreparing = false;
                isListening = true;
                emitState("listening");

                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", voskLocale);
                ok.put("engine", ENGINE_VOSK_OFFLINE);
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
                    if (readShorts == 0) continue;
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
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            emitPartialIfChanged(collectVoskTranscript());
                        }
                    } else {
                        String partial = extractJsonField(recognizer.getPartialResult(), "partial");
                        if (!partial.isEmpty()) {
                            partialCount++;
                            if (partial.length() > partialMaxChars) partialMaxChars = partial.length();
                            lastPartial = partial;
                            if (firstPartialMs < 0) firstPartialMs = elapsedMs;
                            emitPartialIfChanged(collectVoskTranscript());
                        }
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {
                }

                if (!cancelled && sessionSeq.get() == sessionId) {
                    // Flush trailing silence into Vosk so the final spoken word clears decoder lookahead
                    short[] silenceFlush = new short[CHUNK_SHORTS];
                    for (int k = 0; k < 8; k++) {
                        recognizer.acceptWaveForm(silenceFlush, silenceFlush.length);
                    }
                    String tail = extractJsonField(recognizer.getFinalResult(), "text");
                    long finalAtMs = SystemClock.elapsedRealtime();
                    finalChars = tail.length();
                    msStopToFinal = stopRequestedAtMs >= 0L ? Math.max(0L, finalAtMs - stopRequestedAtMs) : 0L;
                    if (!tail.isEmpty()) {
                        appendFinalSegment(tail);
                    }
                    lastPartial = "";

                    String full = collectVoskTranscript();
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
                Log.e(TAG, "Offline Vosk capture error on session #" + sessionId, e);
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
                        if (recorder.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) recorder.stop();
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

    private void stopActiveCaptureInternal() {
        cancelled = false;
        stopRequested = true;
        isPreparing = false;
        if (usingDualAutoEngine) {
            AudioRecord rec = activeRecorder;
            if (rec != null) {
                try {
                    if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                        rec.stop();
                    }
                } catch (Exception ignored) {
                }
            }
        } else if (usingAndroidEngine) {
            mainHandler.post(() -> {
                if (activeAndroidRecognizer != null) {
                    try {
                        activeAndroidRecognizer.stopListening();
                    } catch (Exception ignored) {
                    }
                }
            });
        } else {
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
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        if (!isListening && !isPreparing) {
            String buffered = usingDualAutoEngine
                ? pickStrongerPreview(collectVoskTranscript(), collectAndroidTranscript())
                : (usingAndroidEngine ? collectAndroidTranscript() : collectVoskTranscript());
            call.resolve(buildResultPayload(buffered, true, null, buildDiag()));
            return;
        }
        if (isPreparing && !usingAndroidEngine && activeRecorder == null) {
            cancelled = true;
            stopRequested = true;
            isPreparing = false;
            sessionSeq.incrementAndGet();
            cancelFinalResultFallback();
            emitState("stopped");
            call.resolve(buildResultPayload("", true, null, buildDiag()));
            return;
        }

        final long curSession = activeSessionId;
        stopRequestedAtMs = SystemClock.elapsedRealtime();

        synchronized (stopLock) {
            stopCallPending = call;
            stopCallSessionId = curSession;
        }
        scheduleFinalResultFallback(call, curSession);
        emitState("stopping");
        stopActiveCaptureInternal();
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        sessionSeq.incrementAndGet();
        cancelled = true;
        stopRequested = true;
        isPreparing = false;
        isListening = false;
        cancelFinalResultFallback();

        PluginCall pending = takePendingStopAny();
        synchronized (androidSegmentBuffer) {
            androidSegmentBuffer.setLength(0);
        }
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";

        if (usingDualAutoEngine) {
            AudioRecord rec = activeRecorder;
            if (rec != null) {
                try {
                    if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop();
                } catch (Exception ignored) {
                }
            }
            usingDualAutoEngine = false;
            CountDownLatch latch = captureDoneLatch;
            if (latch != null) {
                try {
                    latch.await(600, TimeUnit.MILLISECONDS);
                } catch (InterruptedException ignored) {
                }
            }
        } else if (usingAndroidEngine) {
            mainHandler.post(this::destroyAndroidRecognizerOnMainLocked);
            usingAndroidEngine = false;
        } else {
            AudioRecord rec = activeRecorder;
            if (rec != null) {
                try {
                    if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop();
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
        }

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
            String partialTranscript;
            if (usingDualAutoEngine) {
                String voskDraft = collectVoskTranscript();
                String androidDraft = collectAndroidTranscript();
                partialTranscript = pickStrongerPreview(voskDraft, androidDraft);
                mainHandler.post(this::destroyAndroidRecognizerOnMainLocked);
                usingDualAutoEngine = false;
                usingAndroidEngine = false;
            } else if (usingAndroidEngine) {
                partialTranscript = collectAndroidTranscript();
                mainHandler.post(this::destroyAndroidRecognizerOnMainLocked);
                usingAndroidEngine = false;
            } else {
                partialTranscript = collectVoskTranscript();
            }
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

    private CompletableFuture<Boolean> ensureTtsReadyAsync() {
        synchronized (ttsLock) {
            if (tts != null && ttsReady) {
                return CompletableFuture.completedFuture(true);
            }
            if (ttsInitFuture != null && !ttsInitFuture.isDone()) {
                return ttsInitFuture;
            }
            final CompletableFuture<Boolean> future = new CompletableFuture<>();
            ttsInitFuture = future;
            try {
                tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
                    synchronized (ttsLock) {
                        if (status == TextToSpeech.SUCCESS && tts != null) {
                            ttsReady = true;
                            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                                @Override
                                public void onStart(String utteranceId) {}

                                @Override
                                public void onDone(String utteranceId) {
                                    JSObject payload = new JSObject();
                                    payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                                    notifyListeners("ttsDone", payload);
                                }

                                @Override
                                @SuppressWarnings("deprecation")
                                public void onError(String utteranceId) {
                                    JSObject payload = new JSObject();
                                    payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                                    notifyListeners("ttsDone", payload);
                                }

                                @Override
                                public void onError(String utteranceId, int errorCode) {
                                    JSObject payload = new JSObject();
                                    payload.put("utteranceId", utteranceId != null ? utteranceId : "");
                                    notifyListeners("ttsDone", payload);
                                }
                            });
                            future.complete(true);
                        } else {
                            ttsReady = false;
                            future.complete(false);
                        }
                    }
                });
            } catch (Exception e) {
                Log.w(TAG, "Android TextToSpeech initialization failed", e);
                ttsReady = false;
                ttsInitFuture = null;
                future.complete(false);
            }
            return future;
        }
    }

    private Locale pickSpeechLocale(String text, String requestedLocale) {
        if (TELUGU_SCRIPT.matcher(text).find()) {
            return new Locale("te", "IN");
        }
        if (DEVANAGARI_SCRIPT.matcher(text).find()) {
            return new Locale("hi", "IN");
        }
        if (requestedLocale != null && !requestedLocale.trim().isEmpty()) {
            String[] parts = requestedLocale.trim().replace('_', '-').split("-");
            if (parts.length >= 2) {
                return new Locale(parts[0], parts[1]);
            }
            return new Locale(parts[0]);
        }
        return new Locale("en", "IN");
    }

    private void stopTtsPlaybackQuietly() {
        synchronized (ttsLock) {
            if (tts != null && ttsReady) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private static String formatForNaturalSpeech(String rawText) {
        if (rawText == null) return "";
        String s = rawText
            .replace("**", "")
            .replace("__", "")
            .replace("`", "")
            .replace("\r\n", "\n")
            .replaceAll("\\n+", ". ")
            .replace(";", ". ")
            .replace("—", ", ")
            .replace("–", " to ")
            .replace("≥", " at least ")
            .replace("≤", " up to ")
            .replace(">=", " at least ")
            .replace("<=", " up to ")
            .replace("°C", " degrees Celsius")
            .replace("°F", " degrees Fahrenheit")
            .replace("/min", " per minute")
            .replace("g/dL", " grams per deciliter")
            .replace("mg/dL", " milligrams per deciliter")
            .replaceAll("\\s*=\\s*", ", ")
            .replaceAll("\\s*\\+\\s*", " and ")
            .replaceAll("\\(([A-Z]{2,5}-\\d+(?:\\.\\d+)?(?:,\\s*[A-Z]{2,5}-\\d+(?:\\.\\d+)?)*)\\)", ". Section $1.");
        s = s.replaceAll("\\s+", " ").trim();
        return s;
    }

    private void applyOfflineTtsSettingsAndVoice(Locale target) {
        if (tts == null) return;
        try {
            tts.setPitch(TTS_SPEECH_PITCH);
            tts.setSpeechRate(TTS_SPEECH_RATE);
        } catch (Exception ignored) {
        }
        Locale chosen = target;
        if (tts.isLanguageAvailable(chosen) < TextToSpeech.LANG_AVAILABLE) {
            Locale enIn = new Locale("en", "IN");
            chosen = tts.isLanguageAvailable(enIn) >= TextToSpeech.LANG_AVAILABLE ? enIn : Locale.ENGLISH;
        }
        try {
            tts.setLanguage(chosen);
        } catch (Exception ignored) {
        }
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices != null && !voices.isEmpty()) {
                Voice bestLocal = null;
                for (Voice v : voices) {
                    if (v == null || v.getLocale() == null) continue;
                    boolean sameLang = v.getLocale().getLanguage().equalsIgnoreCase(chosen.getLanguage());
                    boolean sameCountry = chosen.getCountry().isEmpty()
                        || v.getLocale().getCountry().equalsIgnoreCase(chosen.getCountry());
                    if (sameLang && sameCountry && !v.isNetworkConnectionRequired()) {
                        if (bestLocal == null || v.getQuality() > bestLocal.getQuality()) {
                            bestLocal = v;
                        }
                    }
                }
                if (bestLocal == null) {
                    for (Voice v : voices) {
                        if (v == null || v.getLocale() == null) continue;
                        if (v.getLocale().getLanguage().equalsIgnoreCase(chosen.getLanguage())
                            && !v.isNetworkConnectionRequired()) {
                            bestLocal = v;
                            break;
                        }
                    }
                }
                if (bestLocal != null) {
                    tts.setVoice(bestLocal);
                }
            }
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String rawText = call.getString("text", "");
        String cleanText = formatForNaturalSpeech(rawText);
        if (cleanText.isEmpty()) {
            rejectTyped(call, "recognition_error", "Nothing to read aloud.");
            return;
        }
        if (isListening || isPreparing) {
            stopRequestedAtMs = SystemClock.elapsedRealtime();
            stopActiveCaptureInternal();
        }
        final String requestedLocale = call.getString("locale", "");
        final String utteranceId = "ss-tts-" + SystemClock.elapsedRealtime();

        ensureTtsReadyAsync().whenComplete((ready, err) -> {
            if (err != null || !Boolean.TRUE.equals(ready)) {
                rejectTyped(call, "device_unsupported", "Offline speech output engine (Text-to-Speech) is unavailable on this device.");
                return;
            }
            synchronized (ttsLock) {
                if (tts == null || !ttsReady) {
                    rejectTyped(call, "device_unsupported", "Offline speech output engine is not ready.");
                    return;
                }
                Locale target = pickSpeechLocale(cleanText, requestedLocale);
                applyOfflineTtsSettingsAndVoice(target);
                Bundle params = new Bundle();
                params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId);
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                int result = tts.speak(cleanText, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
                if (result == TextToSpeech.ERROR) {
                    rejectTyped(call, "recognition_error", "Unable to start offline voice output.");
                    return;
                }
                Log.i(TAG, "TTS speak rate=" + TTS_SPEECH_RATE + " pitch=" + TTS_SPEECH_PITCH
                    + " locale=" + target.toLanguageTag() + " chars=" + cleanText.length());
                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("utteranceId", utteranceId);
                ret.put("locale", target.toLanguageTag());
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        stopTtsPlaybackQuietly();
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        stopTtsPlaybackQuietly();
        if (isListening || isPreparing) {
            Log.i(TAG, "App paused during voice capture; stopping cleanly and preserving transcript.");
            stopRequestedAtMs = SystemClock.elapsedRealtime();
            stopActiveCaptureInternal();
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        sessionSeq.incrementAndGet();
        synchronized (ttsLock) {
            if (tts != null) {
                try {
                    tts.stop();
                    tts.shutdown();
                } catch (Exception ignored) {
                }
                tts = null;
                ttsReady = false;
                ttsInitFuture = null;
            }
        }
        cancelled = true;
        stopRequested = true;
        cancelFinalResultFallback();
        mainHandler.post(this::destroyAndroidRecognizerOnMainLocked);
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
            closeVoskModelLocked();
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

    private String collectVoskTranscript() {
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
        diag.put("detectedLocale", detectedLocale.isEmpty() ? activeLocale : detectedLocale);
        diag.put("engine", activeEngine);
        diag.put("offlineVerified", true);
        diag.put("installedOnDeviceLocales", toJsArray(installedMedshieldLocales));
        if (!fallbackReason.isEmpty()) {
            diag.put("fallbackReason", fallbackReason);
        }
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
        obj.put("locale", detectedLocale.isEmpty() ? activeLocale : detectedLocale);
        obj.put("engine", activeEngine);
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
