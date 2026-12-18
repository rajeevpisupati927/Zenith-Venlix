package org.chandrapuri.swasthyasaathi;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothStatusCodes;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@CapacitorPlugin(
    name = "GsmGateway",
    permissions = {
        @Permission(
            alias = GsmGatewayPlugin.BLE_ALIAS,
            strings = {
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT
            }
        )
    }
)
public class GsmGatewayPlugin extends Plugin {
    static final String BLE_ALIAS = "bluetooth";
    private static final String TAG = "GsmGatewayPlugin";
    private static final UUID SERVICE_UUID = UUID.fromString("9b2a0001-7c4e-4b3a-9e12-5d8f00000001");
    private static final UUID CMD_CHAR_UUID = UUID.fromString("9b2a0002-7c4e-4b3a-9e12-5d8f00000002");
    private static final UUID STATUS_CHAR_UUID = UUID.fromString("9b2a0003-7c4e-4b3a-9e12-5d8f00000003");
    private static final UUID CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final long SCAN_TIMEOUT_MS = 5000L;

    private BluetoothGatt activeGatt;
    private BluetoothGattCharacteristic cmdChar;
    private BluetoothGattCharacteristic statusChar;
    private volatile boolean connected = false;
    private volatile String connectedGatewayId = null;
    private volatile boolean lastSimReady = false;
    private volatile boolean lastNetworkReady = false;
    private volatile Integer lastBatteryPercent = null;
    private PluginCall pendingConnectCall = null;
    private final Map<String, BluetoothDevice> discovered = new LinkedHashMap<>();

    private boolean hasBlePermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN)
                == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }

    private BluetoothAdapter getAdapter() {
        BluetoothManager mgr = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return mgr != null ? mgr.getAdapter() : null;
    }

    private void updateCachedStatus(JSObject ev) {
        if (ev.has("simReady")) {
            lastSimReady = ev.optBoolean("simReady", false);
        } else if (ev.has("sim_ready")) {
            lastSimReady = ev.optBoolean("sim_ready", false);
        }
        if (ev.has("networkReady")) {
            lastNetworkReady = ev.optBoolean("networkReady", false);
        } else if (ev.has("network_registered")) {
            lastNetworkReady = ev.optBoolean("network_registered", false);
        }
        if (ev.has("batteryPercent")) {
            lastBatteryPercent = ev.optInt("batteryPercent", -1);
        } else if (ev.has("battery_percent")) {
            lastBatteryPercent = ev.optInt("battery_percent", -1);
        }
    }

    @PluginMethod
    public void getBluetoothPermissionStatus(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", hasBlePermissions());
        call.resolve(out);
    }

    @PluginMethod
    public void requestBluetoothPermission(PluginCall call) {
        if (hasBlePermissions()) {
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        requestPermissionForAlias(BLE_ALIAS, call, "onBlePermissionResult");
    }

    @PermissionCallback
    private void onBlePermissionResult(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", hasBlePermissions());
        call.resolve(out);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void scanGateways(PluginCall call) {
        if (!hasBlePermissions()) {
            call.reject("Bluetooth permissions not granted.");
            return;
        }
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Bluetooth is disabled or unavailable on this device.");
            return;
        }
        BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
        if (scanner == null) {
            call.reject("BLE scanner unavailable.");
            return;
        }
        discovered.clear();
        ScanFilter filter = new ScanFilter.Builder()
            .setServiceUuid(new ParcelUuid(SERVICE_UUID))
            .build();
        ScanSettings settings = new ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build();

        final ScanCallback cb = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult result) {
                BluetoothDevice dev = result.getDevice();
                if (dev != null && dev.getAddress() != null) {
                    discovered.put(dev.getAddress(), dev);
                }
            }
        };

        scanner.startScan(Collections.singletonList(filter), settings, cb);
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                scanner.stopScan(cb);
            } catch (Exception ignored) {
            }
            JSArray arr = new JSArray();
            for (BluetoothDevice dev : discovered.values()) {
                JSObject item = new JSObject();
                item.put("address", dev.getAddress());
                item.put("name", dev.getName() != null ? dev.getName() : "MedShield-GSM-Gateway");
                item.put("bonded", dev.getBondState() == BluetoothDevice.BOND_BONDED);
                arr.put(item);
            }
            JSObject out = new JSObject();
            out.put("gateways", arr);
            call.resolve(out);
        }, SCAN_TIMEOUT_MS);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void pairAndConnect(PluginCall call) {
        if (!hasBlePermissions()) {
            call.reject("Bluetooth permissions not granted.");
            return;
        }
        String address = call.getString("address", "");
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null || address == null || address.trim().isEmpty()) {
            call.reject("Valid gateway BLE address is required.");
            return;
        }
        BluetoothDevice device = discovered.get(address);
        if (device == null) {
            device = adapter.getRemoteDevice(address);
        }
        if (device.getBondState() != BluetoothDevice.BOND_BONDED) {
            device.createBond();
        }
        if (activeGatt != null) {
            activeGatt.close();
            activeGatt = null;
        }
        pendingConnectCall = call;
        final String devId = address;
        activeGatt = device.connectGatt(getContext(), false, new BluetoothGattCallback() {
            @Override
            public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    connected = true;
                    connectedGatewayId = devId;
                    gatt.requestMtu(512);
                    gatt.discoverServices();
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    connected = false;
                    cmdChar = null;
                    statusChar = null;
                    lastSimReady = false;
                    lastNetworkReady = false;
                    if (pendingConnectCall != null) {
                        PluginCall c = pendingConnectCall;
                        pendingConnectCall = null;
                        c.reject("BLE GATT disconnected before service discovery completed.");
                    }
                    JSObject ev = new JSObject();
                    ev.put("connected", false);
                    ev.put("status", "gateway_disconnected");
                    notifyListeners("gatewayStatus", ev);
                }
            }

            @Override
            public void onServicesDiscovered(BluetoothGatt gatt, int status) {
                BluetoothGattService svc = gatt.getService(SERVICE_UUID);
                if (svc != null) {
                    cmdChar = svc.getCharacteristic(CMD_CHAR_UUID);
                    statusChar = svc.getCharacteristic(STATUS_CHAR_UUID);
                    if (statusChar != null) {
                        gatt.setCharacteristicNotification(statusChar, true);
                        BluetoothGattDescriptor desc = statusChar.getDescriptor(CCCD_UUID);
                        if (desc != null) {
                            byte[] enableVal = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                gatt.writeDescriptor(desc, enableVal);
                            } else {
                                desc.setValue(enableVal);
                                gatt.writeDescriptor(desc);
                            }
                        }
                        gatt.readCharacteristic(statusChar);
                    }
                }
                if (pendingConnectCall != null) {
                    PluginCall c = pendingConnectCall;
                    pendingConnectCall = null;
                    JSObject out = new JSObject();
                    out.put("connected", connected && cmdChar != null);
                    out.put("bonded", gatt.getDevice().getBondState() == BluetoothDevice.BOND_BONDED);
                    out.put("gatewayId", connectedGatewayId);
                    c.resolve(out);
                }
            }

            @Override
            public void onCharacteristicRead(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic, byte[] value, int status) {
                if (status == BluetoothGatt.GATT_SUCCESS && STATUS_CHAR_UUID.equals(characteristic.getUuid())) {
                    String jsonStr = new String(value, StandardCharsets.UTF_8);
                    try {
                        JSObject ev = new JSObject(jsonStr);
                        updateCachedStatus(ev);
                        notifyListeners("gatewayStatus", ev);
                    } catch (Exception e) {
                        Log.w(TAG, "Malformed BLE status read payload");
                    }
                }
            }

            @Override
            public void onCharacteristicChanged(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic, byte[] value) {
                if (STATUS_CHAR_UUID.equals(characteristic.getUuid())) {
                    String jsonStr = new String(value, StandardCharsets.UTF_8);
                    try {
                        JSObject ev = new JSObject(jsonStr);
                        updateCachedStatus(ev);
                        notifyListeners("gatewayStatus", ev);
                    } catch (Exception e) {
                        Log.w(TAG, "Malformed BLE status notification");
                    }
                }
            }
        });
    }

    @PluginMethod
    public void getGatewayStatus(PluginCall call) {
        JSObject out = new JSObject();
        out.put("connected", connected && cmdChar != null);
        out.put("gatewayId", connectedGatewayId);
        out.put("simReady", connected && lastSimReady);
        out.put("networkReady", connected && lastNetworkReady);
        if (lastBatteryPercent != null && lastBatteryPercent >= 0) {
            out.put("batteryPercent", lastBatteryPercent);
        }
        out.put("note", connected && cmdChar != null ? "BLE GATT connected" : "No physical GSM gateway paired/connected");
        call.resolve(out);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void sendEncryptedEmergencyCall(PluginCall call) {
        if (!hasBlePermissions()) {
            call.reject("Bluetooth permissions not granted.");
            return;
        }
        if (!connected || activeGatt == null || cmdChar == null) {
            call.reject("Portable GSM gateway is not connected over Bluetooth.");
            return;
        }
        String frameJson = call.getString("frameJson", "");
        if (frameJson == null || frameJson.isEmpty()) {
            call.reject("Encrypted emergency frame is required.");
            return;
        }
        byte[] payloadBytes = frameJson.getBytes(StandardCharsets.UTF_8);
        boolean ok;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            int code = activeGatt.writeCharacteristic(cmdChar, payloadBytes, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
            ok = (code == BluetoothStatusCodes.SUCCESS);
        } else {
            cmdChar.setValue(payloadBytes);
            ok = activeGatt.writeCharacteristic(cmdChar);
        }
        if (!ok) {
            call.reject("Failed to write encrypted frame to GSM gateway.");
            return;
        }
        JSObject out = new JSObject();
        out.put("ack", true);
        out.put("gatewayId", connectedGatewayId);
        call.resolve(out);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void disconnectGateway(PluginCall call) {
        if (activeGatt != null) {
            activeGatt.disconnect();
            activeGatt.close();
            activeGatt = null;
        }
        connected = false;
        cmdChar = null;
        statusChar = null;
        connectedGatewayId = null;
        lastSimReady = false;
        lastNetworkReady = false;
        lastBatteryPercent = null;
        JSObject out = new JSObject();
        out.put("disconnected", true);
        call.resolve(out);
    }
}
