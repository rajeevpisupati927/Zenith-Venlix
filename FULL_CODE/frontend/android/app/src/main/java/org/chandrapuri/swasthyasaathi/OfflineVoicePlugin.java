package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AutomaticGainControl;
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
 * Preloads the Vosk model in background on plugin load() and captures full-sentence 16 kHz PCM
 * directly via AudioRecord (MIC + AutomaticGainControl) so normal speech is never gated out and
 * final buffered words are flushed synchronously before stopListening() resolves.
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
    private static final int CHUNK_SHORTS = 1280; // 80ms frames at 16 kHz for low-latency partials

    private final ExecutorService captureExecutor = Executors.newSingleThreadExecutor();
    private final Object modelLock = new Object();

    private volatile Model model;
    private CompletableFuture<Model> modelLoadingFuture;

    private volatile boolean isListening = false;
    private volatile boolean isPreparing = false;
    private volatile boolean stopRequested = false;
    private volatile boolean cancelled = false;

    private final StringBuilder finalBuffer = new StringBuilder();
    private volatile String lastPartial = "";
    private volatile String lastEmittedPartial = "";
    private volatile CountDownLatch captureDoneLatch;

    @Override
    public void load() {
        LibVosk.setLogLevel(LogLevel.WARNINGS);
        warmupModelAsync();
    }

    private CompletableFuture<Model> warmupModelAsync() {
        synchronized (modelLock) {
            if (model != null) {
                return CompletableFuture.completedFuture(model);
            }
            if (modelLoadingFuture != null && !modelLoadingFuture.isCompletedExceptionally()) {
                return modelLoadingFuture;
            }
            if (!isModelBundled()) {
                CompletableFuture<Model> failed = new CompletableFuture<>();
                failed.completeExceptionally(new IOException("Bundled Telugu speech model missing."));
                return failed;
            }
            CompletableFuture<Model> future = new CompletableFuture<>();
            modelLoadingFuture = future;
            StorageService.unpack(
                getContext(),
                MODEL_ASSET_DIR,
                MODEL_TARGET_DIR,
                (Model unpackedModel) -> {
                    synchronized (modelLock) {
                        model = unpackedModel;
                    }
                    future.complete(unpackedModel);
                },
                (IOException exception) -> {
                    Log.e(TAG, "Failed to unpack Telugu Vosk model", exception);
                    synchronized (modelLock) {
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
        ret.put("permissionState", micState.toString().toLowerCase());
        ret.put("locale", "te-IN");
        ret.put("engine", "vosk-offline");
        ret.put("modelDir", MODEL_ASSET_DIR);
        call.resolve(ret);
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
        CompletableFuture<Model> future = warmupModelAsync();
        future.whenComplete((loadedModel, throwable) -> {
            if (throwable != null || loadedModel == null) {
                isPreparing = false;
                emitError("model_missing", "Unable to load bundled offline Telugu speech model.");
                rejectTyped(call, "model_missing", "Unable to load bundled offline Telugu speech model.");
                return;
            }
            if (cancelled) {
                isPreparing = false;
                call.resolve(buildResultPayload("", false));
                return;
            }
            startCaptureWorker(loadedModel, call);
        });
    }

    @SuppressLint("MissingPermission")
    private AudioRecord createBestAudioRecord(int minBufBytes) {
        int recBufBytes = Math.max(minBufBytes, SAMPLE_RATE_HZ * 2);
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

    private void startCaptureWorker(Model loadedModel, PluginCall startCall) {
        final CountDownLatch doneLatch = new CountDownLatch(1);
        captureDoneLatch = doneLatch;

        captureExecutor.execute(() -> {
            AudioRecord recorder = null;
            AutomaticGainControl agc = null;
            Recognizer recognizer = null;
            boolean resolvedStart = false;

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

                try {
                    if (AutomaticGainControl.isAvailable()) {
                        agc = AutomaticGainControl.create(recorder.getAudioSessionId());
                        if (agc != null) {
                            agc.setEnabled(true);
                        }
                    }
                } catch (Exception ignored) {
                }

                recognizer = new Recognizer(loadedModel, (float) SAMPLE_RATE_HZ);
                recorder.startRecording();
                if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                    throw new IOException("Microphone audio stream failed to start recording.");
                }

                isPreparing = false;
                isListening = true;
                emitState("listening");

                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", "te-IN");
                startCall.resolve(ok);
                resolvedStart = true;

                short[] pcmBuf = new short[CHUNK_SHORTS];
                while (!stopRequested && !cancelled) {
                    int readShorts = recorder.read(pcmBuf, 0, pcmBuf.length);
                    if (readShorts < 0) {
                        throw new IOException("AudioRecord.read failed with code " + readShorts);
                    }
                    if (readShorts == 0) {
                        continue;
                    }

                    boolean phraseCommitted = recognizer.acceptWaveForm(pcmBuf, readShorts);
                    if (phraseCommitted) {
                        String text = extractJsonField(recognizer.getResult(), "text");
                        if (!text.isEmpty()) {
                            appendFinalSegment(text);
                            lastPartial = "";
                            emitPartialIfChanged(collectTranscript());
                        }
                    } else {
                        String partial = extractJsonField(recognizer.getPartialResult(), "partial");
                        if (!partial.isEmpty()) {
                            lastPartial = partial;
                            emitPartialIfChanged(collectTranscript());
                        }
                    }
                }

                try {
                    recorder.stop();
                } catch (Exception ignored) {
                }

                // Drain remaining trailing samples left in hardware buffer before flushing recognizer.
                if (!cancelled) {
                    try {
                        int drained;
                        while ((drained = recorder.read(pcmBuf, 0, pcmBuf.length, AudioRecord.READ_NON_BLOCKING)) > 0) {
                            if (recognizer.acceptWaveForm(pcmBuf, drained)) {
                                String t = extractJsonField(recognizer.getResult(), "text");
                                if (!t.isEmpty()) {
                                    appendFinalSegment(t);
                                    lastPartial = "";
                                }
                            }
                        }
                    } catch (Exception ignored) {
                    }
                    String tail = extractJsonField(recognizer.getFinalResult(), "text");
                    if (!tail.isEmpty()) {
                        appendFinalSegment(tail);
                        lastPartial = "";
                    }
                }

                isListening = false;
                if (!cancelled) {
                    String full = collectTranscript();
                    emitState("stopped");
                    notifyListeners("voiceResult", buildResultPayload(full, true));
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
                if (agc != null) {
                    try {
                        agc.release();
                    } catch (Exception ignored) {
                    }
                }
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

    @PluginMethod
    public void stopListening(PluginCall call) {
        if (!isListening && !isPreparing) {
            call.resolve(buildResultPayload(collectTranscript(), true));
            return;
        }
        cancelled = false;
        stopRequested = true;
        isPreparing = false;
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
                emitState("stopped");
                call.resolve(buildResultPayload(transcript, true));
            }, "OfflineVoiceStopWait").start();
            return;
        }

        isListening = false;
        emitState("stopped");
        call.resolve(buildResultPayload(collectTranscript(), true));
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        cancelled = true;
        stopRequested = true;
        isPreparing = false;
        isListening = false;
        synchronized (finalBuffer) {
            finalBuffer.setLength(0);
        }
        lastPartial = "";
        lastEmittedPartial = "";

        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            try {
                latch.await(500, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
            }
        }
        emitState("stopped");
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        cancelled = true;
        stopRequested = true;
        CountDownLatch latch = captureDoneLatch;
        if (latch != null) {
            try {
                latch.await(500, TimeUnit.MILLISECONDS);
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

    private JSObject buildResultPayload(String transcript, boolean isFinal) {
        String clean = transcript == null ? "" : transcript.trim();
        JSObject obj = new JSObject();
        obj.put("transcript", clean);
        obj.put("isFinal", isFinal);
        obj.put("isEmpty", clean.isEmpty());
        obj.put("locale", "te-IN");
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
