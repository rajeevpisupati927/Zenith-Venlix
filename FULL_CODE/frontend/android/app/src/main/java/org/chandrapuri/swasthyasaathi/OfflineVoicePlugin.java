package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;

import androidx.core.content.ContextCompat;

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
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Offline Telugu speech-to-text plugin backed strictly by Vosk (assets/vosk-model-small-te).
 * - Preloads the single shared Vosk Model asynchronously on load() with retry support on failure
 * - Captures 16 kHz mono 16-bit PCM directly via AudioRecord (MIC source, 50ms chunks)
 * - Uses gentle bounded software RMS leveling for quiet speech instead of aggressive vendor DSP
 * - Tunes Kaldi endpointer delays so brief breathing pauses stay continuous across a sentence
 * - Handles AudioManager focus loss / phone calls / app backgrounding cleanly while preserving
 *   any already captured speech transcript before releasing AudioRecord & Recognizer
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
    private static final String MODEL_ASSET_DIR = "vosk-model-small-te";
    private static final String MODEL_TARGET_DIR = "vosk_model_te";
    private static final int SAMPLE_RATE_HZ = 16000;
    private static final int CHUNK_SHORTS = 800; // 50 ms frames at 16 kHz

    // Gentle bounded software RMS leveling for quiet conversational speech without noise-gate clipping
    private static final double MIN_SPEECH_RMS = 140.0;
    private static final double TARGET_RMS = 2400.0;
    private static final double MAX_SOFT_GAIN = 3.2;

    private final ExecutorService captureExecutor = Executors.newSingleThreadExecutor();
    private final Object modelLock = new Object();

    private volatile Model model;
    private volatile String modelState = "idle"; // idle | loading | ready | error | missing
    private volatile String modelError = null;
    private volatile long lastModelLoadMs = -1L;
    private CompletableFuture<Model> modelLoadingFuture;

    private volatile boolean isListening = false;
    private volatile boolean isPreparing = false;
    private volatile boolean stopRequested = false;
    private volatile boolean cancelled = false;

    private final StringBuilder finalBuffer = new StringBuilder();
    private volatile String lastPartial = "";
    private volatile String lastEmittedPartial = "";
    private volatile CountDownLatch captureDoneLatch;
    private volatile AudioRecord activeRecorder;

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
        warmupModelAsync();
    }

    private CompletableFuture<Model> warmupModelAsync() {
        synchronized (modelLock) {
            if (model != null) {
                modelState = "ready";
                return CompletableFuture.completedFuture(model);
            }
            if (modelLoadingFuture != null && !modelLoadingFuture.isCompletedExceptionally()) {
                return modelLoadingFuture;
            }
            if (!isModelBundled()) {
                modelState = "missing";
                modelError = "Bundled offline Telugu speech model (vosk-model-small-te) is missing.";
                CompletableFuture<Model> failed = new CompletableFuture<>();
                failed.completeExceptionally(new IOException(modelError));
                return failed;
            }
            modelState = "loading";
            modelError = null;
            final long t0 = SystemClock.elapsedRealtime();
            CompletableFuture<Model> future = new CompletableFuture<>();
            modelLoadingFuture = future;
            StorageService.unpack(
                getContext(),
                MODEL_ASSET_DIR,
                MODEL_TARGET_DIR,
                (Model unpackedModel) -> {
                    synchronized (modelLock) {
                        model = unpackedModel;
                        modelState = "ready";
                        modelError = null;
                        lastModelLoadMs = SystemClock.elapsedRealtime() - t0;
                    }
                    Log.i(TAG, "Preloaded Telugu Vosk model in " + lastModelLoadMs + " ms");
                    future.complete(unpackedModel);
                },
                (IOException exception) -> {
                    Log.e(TAG, "Failed to unpack Telugu Vosk model", exception);
                    synchronized (modelLock) {
                        modelState = "error";
                        modelError = exception.getMessage() != null
                            ? exception.getMessage()
                            : "Unable to load bundled Telugu speech model.";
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

    private boolean isModelBundled() {
        try {
            String[] entries = getContext().getAssets().list(MODEL_ASSET_DIR);
            return entries != null && entries.length > 0;
        } catch (IOException e) {
            return false;
        }
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject ret = new JSObject();
        boolean hasMic = hasMicrophoneFeature();
        boolean hasModel = isModelBundled();
        PermissionState micState = getPermissionState("microphone");
        ret.put("supported", hasMic && hasModel);
        ret.put("hasMicrophone", hasMic);
        ret.put("modelBundled", hasModel);
        ret.put("modelPreloaded", model != null);
        ret.put("modelState", hasModel ? modelState : "missing");
        if (modelError != null) {
            ret.put("modelError", modelError);
        }
        if (lastModelLoadMs >= 0) {
            ret.put("modelLoadMs", lastModelLoadMs);
        }
        ret.put("permissionState", micState.toString().toLowerCase());
        ret.put("locale", "te-IN");
        ret.put("engine", "vosk-offline");
        ret.put("modelDir", MODEL_ASSET_DIR);
        call.resolve(ret);
    }

    @PluginMethod
    public void preloadModel(PluginCall call) {
        if (!isModelBundled()) {
            rejectTyped(call, "model_missing", "Bundled offline Telugu speech model (vosk-model-small-te) is missing.");
            return;
        }
        warmupModelAsync().whenComplete((loaded, err) -> {
            if (err != null || loaded == null) {
                rejectTyped(call, "model_missing", modelError != null ? modelError : "Model preload failed.");
                return;
            }
            JSObject ok = new JSObject();
            ok.put("ready", true);
            ok.put("modelLoadMs", lastModelLoadMs);
            call.resolve(ok);
        });
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (!hasMicrophoneFeature()) {
            rejectTyped(call, "device_unsupported", "This device does not have a supported microphone.");
            return;
        }
        if (!isModelBundled()) {
            rejectTyped(call, "model_missing", "Bundled offline Telugu speech model (vosk-model-small-te) is missing.");
            return;
        }
        if (isListening || isPreparing) {
            rejectTyped(call, "already_listening", "Offline voice recognition is already active.");
            return;
        }

        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissionForAlias("microphone", call, "handleMicrophonePermission");
            return;
        }

        beginModelAndRecognition(call);
    }

    @PermissionCallback
    private void handleMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            rejectTyped(
                call,
                "permission_denied",
                "Microphone permission is required for offline Telugu voice input. You can still type notes manually."
            );
            return;
        }
        beginModelAndRecognition(call);
    }

    private void beginModelAndRecognition(PluginCall call) {
        isPreparing = true;
        cancelled = false;
        stopRequested = false;
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";

        Model readyModel = model;
        if (readyModel != null) {
            startCaptureWorker(readyModel, call);
            return;
        }

        emitState("loading_model");
        warmupModelAsync().whenComplete((loadedModel, throwable) -> {
            if (throwable != null || loadedModel == null) {
                isPreparing = false;
                String msg = modelError != null ? modelError : "Unable to load bundled offline Telugu speech model.";
                emitError("model_missing", msg);
                rejectTyped(call, "model_missing", msg);
                return;
            }
            if (cancelled || stopRequested) {
                isPreparing = false;
                emitState("stopped");
                call.resolve(buildResultPayload("", false, null));
                return;
            }
            startCaptureWorker(loadedModel, call);
        });
    }

    @SuppressLint("MissingPermission")
    private AudioRecord createBestAudioRecord(int minBufBytes) {
        // Generous ring buffer (~400ms) avoids hardware overruns during UI/GC without delaying 50ms reads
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

    private void startCaptureWorker(Model loadedModel, PluginCall startCall) {
        final CountDownLatch doneLatch = new CountDownLatch(1);
        captureDoneLatch = doneLatch;
        final long startReqMs = SystemClock.elapsedRealtime();

        captureExecutor.execute(() -> {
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
                    // Keep beam/LM alive across brief 0.5-1.1s mid-sentence pauses
                    recognizer.setEndpointerDelays(5.0f, 1.2f, 25.0f);
                } catch (Throwable ignored) {
                }

                requestTransientAudioFocus();
                recorder.startRecording();
                if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                    throw new IOException("Microphone audio stream failed to start recording.");
                }

                long micInitMs = SystemClock.elapsedRealtime() - startReqMs;
                isPreparing = false;
                isListening = true;
                emitState("listening");

                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", "te-IN");
                ok.put("micInitMs", micInitMs);
                ok.put("modelLoadMs", lastModelLoadMs);
                startCall.resolve(ok);
                resolvedStart = true;

                short[] pcmBuf = new short[CHUNK_SHORTS];
                while (!stopRequested && !cancelled) {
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
                    if (phraseCommitted) {
                        String text = extractJsonField(recognizer.getResult(), "text");
                        if (!text.isEmpty()) {
                            appendFinalSegment(text);
                            lastPartial = "";
                            if (firstPartialMs < 0) {
                                firstPartialMs = SystemClock.elapsedRealtime() - startReqMs;
                            }
                            emitPartialIfChanged(collectTranscript());
                        }
                    } else {
                        String partial = extractJsonField(recognizer.getPartialResult(), "partial");
                        if (!partial.isEmpty()) {
                            lastPartial = partial;
                            if (firstPartialMs < 0) {
                                firstPartialMs = SystemClock.elapsedRealtime() - startReqMs;
                            }
                            emitPartialIfChanged(collectTranscript());
                        }
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {
                }

                if (!cancelled) {
                    String tail = extractJsonField(recognizer.getFinalResult(), "text");
                    if (!tail.isEmpty()) {
                        appendFinalSegment(tail);
                        lastPartial = "";
                    }
                }

                isListening = false;
                if (!cancelled) {
                    String full = collectTranscript();
                    JSObject metrics = new JSObject();
                    metrics.put("micInitMs", micInitMs);
                    metrics.put("modelLoadMs", lastModelLoadMs);
                    metrics.put("firstPartialMs", firstPartialMs);
                    metrics.put("framesRead", framesRead);
                    emitState("stopped");
                    notifyListeners("voiceResult", buildResultPayload(full, true, metrics));
                }
            } catch (Exception e) {
                isPreparing = false;
                isListening = false;
                Log.e(TAG, "Offline speech capture error", e);
                String msg = e.getMessage() != null ? e.getMessage() : "Offline speech recognition error.";
                if (!resolvedStart) {
                    emitError("recognition_error", "Unable to start offline speech recognition: " + msg);
                    rejectTyped(startCall, "recognition_error", "Unable to start offline speech recognition: " + msg);
                } else if (!cancelled) {
                    emitError("recognition_error", msg);
                    emitState("stopped");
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
            call.resolve(buildResultPayload(collectTranscript(), true, null));
            return;
        }
        final long tStop = SystemClock.elapsedRealtime();
        stopActiveCaptureAndEmit();
        emitState("stopping");

        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            new Thread(() -> {
                try {
                    latch.await(2000, TimeUnit.MILLISECONDS);
                } catch (InterruptedException ignored) {
                }
                isListening = false;
                String transcript = collectTranscript();
                JSObject metrics = new JSObject();
                metrics.put("stopFlushMs", SystemClock.elapsedRealtime() - tStop);
                metrics.put("modelLoadMs", lastModelLoadMs);
                emitState("stopped");
                call.resolve(buildResultPayload(transcript, true, metrics));
            }, "OfflineVoiceStopWait").start();
            return;
        }

        isListening = false;
        emitState("stopped");
        call.resolve(buildResultPayload(collectTranscript(), true, null));
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        cancelled = true;
        stopRequested = true;
        isPreparing = false;
        isListening = false;
        AudioRecord rec = activeRecorder;
        if (rec != null) {
            try {
                if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                    rec.stop();
                }
            } catch (Exception ignored) {
            }
        }
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";

        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            try {
                latch.await(600, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
            }
        }
        emitState("stopped");
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        // Gracefully flush and stop active microphone capture on screen lock, call, or app switch
        if (isListening || isPreparing) {
            Log.i(TAG, "App paused during voice capture; stopping cleanly and preserving transcript.");
            stopActiveCaptureAndEmit();
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        cancelled = true;
        stopRequested = true;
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
            if (model != null) {
                try {
                    model.close();
                } catch (Exception ignored) {
                }
                model = null;
            }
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

    private JSObject buildResultPayload(String transcript, boolean isFinal, JSObject metrics) {
        String clean = transcript == null ? "" : transcript.trim();
        JSObject obj = new JSObject();
        obj.put("transcript", clean);
        obj.put("isFinal", isFinal);
        obj.put("isEmpty", clean.isEmpty());
        obj.put("locale", "te-IN");
        if (metrics != null) {
            obj.put("metrics", metrics);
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
