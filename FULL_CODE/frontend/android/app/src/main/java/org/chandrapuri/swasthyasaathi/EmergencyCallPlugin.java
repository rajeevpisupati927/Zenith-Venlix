package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;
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

import java.util.List;

@CapacitorPlugin(
    name = "EmergencyCall",
    permissions = {
        @Permission(
            alias = EmergencyCallPlugin.CALL_PERMISSION_ALIAS,
            strings = { Manifest.permission.CALL_PHONE }
        )
    }
)
public class EmergencyCallPlugin extends Plugin {
    static final String CALL_PERMISSION_ALIAS = "callPhone";
    private static final String TAG = "EmergencyCallPlugin";
    private static final long CALL_DEBOUNCE_MS = 2500L;
    private static final String AUDIO_RESTRICTION_REASON =
        "Android 15 restricts cellular call uplink audio (AudioFocus_For_Phone_Ring_And_Calls owned by com.android.server.telecom). Third-party apps cannot inject TTS or recorded audio into a live SIM call.";

    private final Object callLock = new Object();
    private long lastCallAttemptMs = 0L;

    private boolean isCallPermissionGranted() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.CALL_PHONE)
            == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isAirplaneModeOn() {
        try {
            return Settings.Global.getInt(getContext().getContentResolver(), Settings.Global.AIRPLANE_MODE_ON, 0) == 1;
        } catch (Exception ignored) {
            return false;
        }
    }

    private JSObject buildPermissionPayload() {
        boolean granted = isCallPermissionGranted();
        PermissionState state = getPermissionState(CALL_PERMISSION_ALIAS);
        String statusStr;
        if (granted) {
            statusStr = "granted";
        } else if (state == PermissionState.DENIED) {
            statusStr = "denied";
        } else if (state == PermissionState.PROMPT_WITH_RATIONALE) {
            statusStr = "prompt-with-rationale";
        } else {
            statusStr = "prompt";
        }
        JSObject out = new JSObject();
        out.put("status", statusStr);
        out.put("canDirectCall", granted);
        return out;
    }

    @PluginMethod
    public void getCallPermissionStatus(PluginCall call) {
        call.resolve(buildPermissionPayload());
    }

    @PluginMethod
    public void requestCallPermission(PluginCall call) {
        if (isCallPermissionGranted()) {
            call.resolve(buildPermissionPayload());
            return;
        }
        requestPermissionForAlias(CALL_PERMISSION_ALIAS, call, "handleCallPermissionResult");
    }

    @PermissionCallback
    private void handleCallPermissionResult(PluginCall call) {
        call.resolve(buildPermissionPayload());
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void getSimAndCellularStatus(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        boolean telephonySupported = pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY);
        boolean airplaneMode = isAirplaneModeOn();

        TelephonyManager tm = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        int simState = tm != null ? tm.getSimState() : TelephonyManager.SIM_STATE_UNKNOWN;
        boolean simReady = simState == TelephonyManager.SIM_STATE_READY;
        boolean voiceServiceAvailable = telephonySupported && simReady && !airplaneMode;

        int dualSimCount = 0;
        JSArray simOptions = new JSArray();
        boolean hasReadPhoneState = ContextCompat.checkSelfPermission(
            getContext(), Manifest.permission.READ_PHONE_STATE
        ) == PackageManager.PERMISSION_GRANTED;

        if (hasReadPhoneState && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
            try {
                SubscriptionManager sm = (SubscriptionManager) getContext().getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
                if (sm != null) {
                    List<SubscriptionInfo> list = sm.getActiveSubscriptionInfoList();
                    if (list != null) {
                        dualSimCount = list.size();
                        int defaultVoiceSubId = SubscriptionManager.getDefaultVoiceSubscriptionId();
                        for (SubscriptionInfo info : list) {
                            JSObject item = new JSObject();
                            item.put("subId", info.getSubscriptionId());
                            item.put("slotIndex", info.getSimSlotIndex() + 1);
                            CharSequence carrier = info.getCarrierName();
                            item.put("carrierName", carrier != null ? carrier.toString() : ("SIM " + (info.getSimSlotIndex() + 1)));
                            item.put("isDefaultVoice", info.getSubscriptionId() == defaultVoiceSubId);
                            simOptions.put(item);
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }

        JSObject out = new JSObject();
        out.put("telephonySupported", telephonySupported);
        out.put("airplaneMode", airplaneMode);
        out.put("simReady", simReady);
        out.put("voiceServiceAvailable", voiceServiceAvailable);
        out.put("callPermissionGranted", isCallPermissionGranted());
        out.put("dualSimCount", dualSimCount);
        out.put("simOptions", simOptions);
        out.put("audioInjectionSupported", false);
        out.put("audioRestrictionReason", AUDIO_RESTRICTION_REASON);
        call.resolve(out);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            JSObject out = new JSObject();
            out.put("opened", true);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Unable to open Android App Settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void callHospital(PluginCall call) {
        String rawNumber = call.getString("phoneNumber", "");
        String cleanNumber = rawNumber == null ? "" : rawNumber.replaceAll("[^0-9+]", "").trim();
        if (cleanNumber.isEmpty()) {
            call.reject("Valid emergency phone number is required.");
            return;
        }

        if (isAirplaneModeOn()) {
            JSObject out = new JSObject();
            out.put("launched", false);
            out.put("mode", "no_cellular_service");
            out.put("canDirectCall", isCallPermissionGranted());
            out.put("audioInjectionSupported", false);
            out.put("message", "Airplane Mode is ON. Turn off Airplane Mode to place a SIM call.");
            call.resolve(out);
            return;
        }

        TelephonyManager tm = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        if (tm != null && tm.getSimState() == TelephonyManager.SIM_STATE_ABSENT) {
            JSObject out = new JSObject();
            out.put("launched", false);
            out.put("mode", "no_cellular_service");
            out.put("canDirectCall", isCallPermissionGranted());
            out.put("audioInjectionSupported", false);
            out.put("message", "No SIM card detected. Insert a SIM or use another phone.");
            call.resolve(out);
            return;
        }

        synchronized (callLock) {
            long now = SystemClock.elapsedRealtime();
            if (now - lastCallAttemptMs < CALL_DEBOUNCE_MS) {
                JSObject debounced = new JSObject();
                debounced.put("launched", false);
                debounced.put("mode", "debounced");
                debounced.put("canDirectCall", isCallPermissionGranted());
                debounced.put("audioInjectionSupported", false);
                debounced.put("message", "Call already initiated. Please wait.");
                call.resolve(debounced);
                return;
            }
            lastCallAttemptMs = now;
        }

        boolean granted = isCallPermissionGranted();
        if (!granted) {
            PermissionState state = getPermissionState(CALL_PERMISSION_ALIAS);
            if (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE) {
                requestPermissionForAlias(CALL_PERMISSION_ALIAS, call, "handleCallAfterPermission");
                return;
            }
        }
        executeCallOrFallback(call, cleanNumber, granted);
    }

    @PermissionCallback
    private void handleCallAfterPermission(PluginCall call) {
        String rawNumber = call.getString("phoneNumber", "");
        String cleanNumber = rawNumber == null ? "" : rawNumber.replaceAll("[^0-9+]", "").trim();
        if (cleanNumber.isEmpty()) {
            call.reject("Valid emergency phone number is required.");
            return;
        }
        executeCallOrFallback(call, cleanNumber, isCallPermissionGranted());
    }

    @SuppressLint("MissingPermission")
    private void executeCallOrFallback(PluginCall call, String cleanNumber, boolean granted) {
        Uri telUri = Uri.parse("tel:" + cleanNumber);
        int requestedSlot = call.getInt("simSlotIndex", -1);

        if (granted) {
            try {
                Intent callIntent = new Intent(Intent.ACTION_CALL, telUri);
                callIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (requestedSlot >= 1 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    try {
                        TelecomManager telecom = (TelecomManager) getContext().getSystemService(Context.TELECOM_SERVICE);
                        if (telecom != null) {
                            List<PhoneAccountHandle> accounts = telecom.getCallCapablePhoneAccounts();
                            if (accounts != null && requestedSlot - 1 < accounts.size()) {
                                callIntent.putExtra(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, accounts.get(requestedSlot - 1));
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }
                getActivity().startActivity(callIntent);
                Log.i(TAG, "SIM emergency call launched via ACTION_CALL");
                JSObject out = new JSObject();
                out.put("launched", true);
                out.put("mode", "direct_call");
                out.put("canDirectCall", true);
                out.put("permissionStatus", "granted");
                out.put("audioInjectionSupported", false);
                out.put("message", "SIM call initiated. Read the displayed emergency village message aloud to the receiver.");
                call.resolve(out);
                return;
            } catch (SecurityException secErr) {
                Log.w(TAG, "CALL_PHONE permission revoked at call time; falling back to ACTION_DIAL");
                granted = false;
            } catch (ActivityNotFoundException noApp) {
                call.reject("No phone calling app is available on this device.");
                return;
            } catch (Exception err) {
                call.reject("Unable to initiate direct SIM call: " + err.getMessage());
                return;
            }
        }

        // Permission denied or revoked: safe ACTION_DIAL fallback without bypassing OS restrictions.
        try {
            Intent dialIntent = new Intent(Intent.ACTION_DIAL, telUri);
            dialIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(dialIntent);
            Log.i(TAG, "Emergency call opened via ACTION_DIAL fallback");
            JSObject perm = buildPermissionPayload();
            JSObject out = new JSObject();
            out.put("launched", true);
            out.put("mode", "dialer_fallback");
            out.put("canDirectCall", false);
            out.put("permissionStatus", perm.getString("status"));
            out.put("audioInjectionSupported", false);
            out.put(
                "message",
                "Phone call permission is required for one-tap calling. Opened Android dialer—tap Call, or enable Phone permission in App Settings."
            );
            call.resolve(out);
        } catch (ActivityNotFoundException noDialer) {
            call.reject("No dialer application is available on this device.");
        } catch (Exception err) {
            call.reject("Unable to open phone dialer: " + err.getMessage());
        }
    }
}
