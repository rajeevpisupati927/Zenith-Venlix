package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.content.pm.PackageManager;
import android.util.Log;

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
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;
import org.vosk.android.StorageService;

import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Offline Telugu speech-to-text plugin backed strictly by Vosk (assets/vosk-model-small-te).
 * Zero cloud APIs, zero network calls.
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
public class OfflineVoicePlugin extends Plugin implements RecognitionListener {
    private static final String TAG = "OfflineVoicePlugin";
    private static final String MODEL_ASSET_DIR = "vosk-model-small-te";
    private static final String MODEL_TARGET_DIR = "vosk_model_te";
    private static final float SAMPLE_RATE_HZ = 16000.0f;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private Model model;
    private SpeechService speechService;
    private volatile boolean isListening = false;
    private volatile boolean isPreparing = false;
    private volatile boolean cancelled = false;
    private final StringBuilder finalBuffer = new StringBuilder();
    private String lastPartial = "";
    private PluginCall stopCallPending = null;

    @Override
    public void load() {
        LibVosk.setLogLevel(LogLevel.WARNINGS);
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

        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "handleMicrophonePermission");
            return;
        }

        beginModelAndRecognition(call);
    }

    @PermissionCallback
    private void handleMicrophonePermission(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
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
        finalBuffer.setLength(0);
        lastPartial = "";
        stopCallPending = null;
        emitState("loading_model");

        if (model != null) {
            startSpeechServiceOnMainOrWorker(call);
            return;
        }

        StorageService.unpack(
            getContext(),
            MODEL_ASSET_DIR,
            MODEL_TARGET_DIR,
            (Model unpackedModel) -> {
                model = unpackedModel;
                if (cancelled) {
                    isPreparing = false;
                    call.resolve(buildResultPayload("", false));
                    return;
                }
                startSpeechServiceOnMainOrWorker(call);
            },
            (IOException exception) -> {
                isPreparing = false;
                Log.e(TAG, "Failed to unpack Telugu Vosk model", exception);
                emitError("model_missing", "Unable to load bundled offline Telugu speech model.");
                rejectTyped(call, "model_missing", "Unable to load bundled offline Telugu speech model.");
            }
        );
    }

    private void startSpeechServiceOnMainOrWorker(PluginCall call) {
        executor.execute(() -> {
            try {
                Recognizer rec = new Recognizer(model, SAMPLE_RATE_HZ);
                SpeechService service = new SpeechService(rec, SAMPLE_RATE_HZ);
                speechService = service;
                boolean started = service.startListening(this);
                if (!started) {
                    isPreparing = false;
                    service.shutdown();
                    speechService = null;
                    rejectTyped(call, "recognition_error", "Microphone audio stream could not start.");
                    return;
                }
                isPreparing = false;
                isListening = true;
                emitState("listening");
                JSObject ok = new JSObject();
                ok.put("started", true);
                ok.put("locale", "te-IN");
                call.resolve(ok);
            } catch (Exception e) {
                isPreparing = false;
                isListening = false;
                Log.e(TAG, "Failed to start Vosk SpeechService", e);
                emitError("recognition_error", "Unable to initialize offline audio capture: " + e.getMessage());
                rejectTyped(call, "recognition_error", "Unable to start offline speech recognition: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        if (!isListening && !isPreparing) {
            call.resolve(buildResultPayload(collectTranscript(), false));
            return;
        }
        cancelled = false;
        stopCallPending = call;
        isPreparing = false;
        isListening = false;
        emitState("stopping");

        SpeechService current = speechService;
        if (current != null) {
            try {
                current.stop();
                current.shutdown();
            } catch (Exception e) {
                Log.w(TAG, "Error stopping SpeechService", e);
            }
            speechService = null;
        }

        // If onFinalResult hasn't resolved stopCallPending yet, resolve cleanly with collected buffer.
        if (stopCallPending != null) {
            String transcript = collectTranscript();
            PluginCall pending = stopCallPending;
            stopCallPending = null;
            emitState("stopped");
            pending.resolve(buildResultPayload(transcript, true));
        }
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        cancelled = true;
        isPreparing = false;
        isListening = false;
        stopCallPending = null;
        finalBuffer.setLength(0);
        lastPartial = "";

        SpeechService current = speechService;
        if (current != null) {
            try {
                current.cancel();
                current.shutdown();
            } catch (Exception e) {
                Log.w(TAG, "Error cancelling SpeechService", e);
            }
            speechService = null;
        }
        emitState("stopped");
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @Override
    public void onPartialResult(String hypothesis) {
        if (cancelled) return;
        String partial = extractJsonField(hypothesis, "partial");
        if (!partial.isEmpty()) {
            lastPartial = partial;
            JSObject payload = new JSObject();
            payload.put("text", combineText(finalBuffer.toString(), partial));
            notifyListeners("voicePartial", payload);
        }
    }

    @Override
    public void onResult(String hypothesis) {
        if (cancelled) return;
        String text = extractJsonField(hypothesis, "text");
        if (!text.isEmpty()) {
            if (finalBuffer.length() > 0) finalBuffer.append(' ');
            finalBuffer.append(text);
            lastPartial = "";
            JSObject payload = new JSObject();
            payload.put("text", finalBuffer.toString().trim());
            payload.put("isFinal", false);
            notifyListeners("voicePartial", payload);
        }
    }

    @Override
    public void onFinalResult(String hypothesis) {
        if (cancelled) return;
        String text = extractJsonField(hypothesis, "text");
        if (!text.isEmpty()) {
            if (finalBuffer.length() > 0) finalBuffer.append(' ');
            finalBuffer.append(text);
            lastPartial = "";
        }
        String full = collectTranscript();
        isListening = false;
        emitState("stopped");

        JSObject resultPayload = buildResultPayload(full, true);
        notifyListeners("voiceResult", resultPayload);

        if (stopCallPending != null) {
            PluginCall pending = stopCallPending;
            stopCallPending = null;
            pending.resolve(resultPayload);
        }
    }

    @Override
    public void onError(Exception exception) {
        isListening = false;
        isPreparing = false;
        String msg = exception != null && exception.getMessage() != null
            ? exception.getMessage()
            : "Offline speech recognition error.";
        emitError("recognition_error", msg);
        emitState("stopped");
        if (stopCallPending != null) {
            PluginCall pending = stopCallPending;
            stopCallPending = null;
            rejectTyped(pending, "recognition_error", msg);
        }
    }

    @Override
    public void onTimeout() {
        isListening = false;
        isPreparing = false;
        String full = collectTranscript();
        emitState("stopped");
        JSObject resultPayload = buildResultPayload(full, true);
        notifyListeners("voiceResult", resultPayload);
        if (stopCallPending != null) {
            PluginCall pending = stopCallPending;
            stopCallPending = null;
            pending.resolve(resultPayload);
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (speechService != null) {
            try {
                speechService.stop();
                speechService.shutdown();
            } catch (Exception ignored) {
            }
            speechService = null;
        }
        if (model != null) {
            try {
                model.close();
            } catch (Exception ignored) {
            }
            model = null;
        }
        executor.shutdownNow();
    }

    private String collectTranscript() {
        return combineText(finalBuffer.toString(), lastPartial);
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
