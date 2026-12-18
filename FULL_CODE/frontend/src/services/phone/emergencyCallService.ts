import { Capacitor, registerPlugin } from '@capacitor/core';
import { getConfiguredHospitalPhone, HOSPITAL_PHONE_MISSING_LABEL, normalizeDialablePhone } from '../../config/emergencyContacts';

export type CallPermissionState = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale' | 'unavailable';

export type SimEmergencyCallState =
  | 'Ready'
  | 'Preparing Emergency Call'
  | 'Calling'
  | 'Call Connected'
  | 'Manual Message Required'
  | 'Completed'
  | 'Call Failed'
  | 'Permission Required'
  | 'No Cellular Service';

export interface SimSlotOption {
  subId: number;
  slotIndex: number;
  carrierName: string;
  isDefaultVoice: boolean;
}

export interface SimCellularStatus {
  telephonySupported: boolean;
  airplaneMode: boolean;
  simReady: boolean;
  voiceServiceAvailable: boolean;
  callPermissionGranted: boolean;
  dualSimCount: number;
  simOptions: SimSlotOption[];
  audioInjectionSupported: boolean;
  audioRestrictionReason: string;
}

export interface CallPermissionStatus {
  status: CallPermissionState;
  canDirectCall: boolean;
}

export interface EmergencyCallOutcome {
  launched: boolean;
  mode: 'direct_call' | 'dialer_fallback' | 'debounced' | 'no_cellular_service' | 'web_tel' | 'failed';
  uiState: SimEmergencyCallState;
  canDirectCall: boolean;
  audioInjectionSupported: boolean;
  permissionStatus?: CallPermissionState;
  message: string;
}

export interface EmergencyCallNativePlugin {
  getCallPermissionStatus(): Promise<CallPermissionStatus>;
  requestCallPermission(): Promise<CallPermissionStatus>;
  getSimAndCellularStatus(): Promise<SimCellularStatus>;
  openAppSettings(): Promise<{ opened: boolean }>;
  callHospital(options: { phoneNumber: string; simSlotIndex?: number }): Promise<{
    launched: boolean;
    mode: EmergencyCallOutcome['mode'];
    canDirectCall: boolean;
    permissionStatus?: CallPermissionState;
    audioInjectionSupported?: boolean;
    message: string;
  }>;
}

const EmergencyCallPlugin = registerPlugin<EmergencyCallNativePlugin>('EmergencyCall');

const PERMISSION_GRANTED_STORAGE_KEY = 'swasthya_saathi_call_perm_granted_v1';
const CALL_COOLDOWN_MS = 2500;

let lastCallTimestampMs = 0;

export function resetEmergencyCallDebounceForTests(): void {
  lastCallTimestampMs = 0;
}

export function isEmergencyCallPluginAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('EmergencyCall');
  } catch {
    return false;
  }
}

export function getRememberedCallPermissionGranted(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(PERMISSION_GRANTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function setRememberedCallPermissionGranted(granted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (granted) {
      window.localStorage.setItem(PERMISSION_GRANTED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(PERMISSION_GRANTED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

export async function getSimCellularStatus(
  plugin: EmergencyCallNativePlugin = EmergencyCallPlugin,
  nativeAvailable: boolean = isEmergencyCallPluginAvailable(),
): Promise<SimCellularStatus> {
  if (!nativeAvailable) {
    return {
      telephonySupported: false,
      airplaneMode: false,
      simReady: false,
      voiceServiceAvailable: false,
      callPermissionGranted: false,
      dualSimCount: 0,
      simOptions: [],
      audioInjectionSupported: false,
      audioRestrictionReason:
        'Native Android telephony is unavailable in web preview.',
    };
  }
  try {
    return await plugin.getSimAndCellularStatus();
  } catch {
    return {
      telephonySupported: false,
      airplaneMode: false,
      simReady: false,
      voiceServiceAvailable: false,
      callPermissionGranted: getRememberedCallPermissionGranted(),
      dualSimCount: 0,
      simOptions: [],
      audioInjectionSupported: false,
      audioRestrictionReason: 'Unable to query SIM telephony status.',
    };
  }
}

export async function getCallPermissionStatus(
  plugin: EmergencyCallNativePlugin = EmergencyCallPlugin,
  nativeAvailable: boolean = isEmergencyCallPluginAvailable(),
): Promise<CallPermissionStatus> {
  if (!nativeAvailable) {
    return { status: 'unavailable', canDirectCall: false };
  }
  const res = await plugin.getCallPermissionStatus();
  setRememberedCallPermissionGranted(Boolean(res.canDirectCall));
  return res;
}

export async function requestCallPermissionOnce(
  plugin: EmergencyCallNativePlugin = EmergencyCallPlugin,
  nativeAvailable: boolean = isEmergencyCallPluginAvailable(),
): Promise<CallPermissionStatus> {
  if (!nativeAvailable) {
    return { status: 'unavailable', canDirectCall: false };
  }
  const current = await plugin.getCallPermissionStatus();
  if (current.canDirectCall) {
    setRememberedCallPermissionGranted(true);
    return current;
  }
  const updated = await plugin.requestCallPermission();
  setRememberedCallPermissionGranted(Boolean(updated.canDirectCall));
  return updated;
}

export async function openCallPermissionSettings(
  plugin: EmergencyCallNativePlugin = EmergencyCallPlugin,
  nativeAvailable: boolean = isEmergencyCallPluginAvailable(),
): Promise<boolean> {
  if (!nativeAvailable) return false;
  const res = await plugin.openAppSettings();
  return Boolean(res.opened);
}

export async function callHospitalDirect(
  phoneNumber: string = getConfiguredHospitalPhone(),
  plugin: EmergencyCallNativePlugin = EmergencyCallPlugin,
  nativeAvailable: boolean = isEmergencyCallPluginAvailable(),
  simSlotIndex?: number,
): Promise<EmergencyCallOutcome> {
  const cleanNumber = normalizeDialablePhone(phoneNumber);
  if (!cleanNumber) {
    return {
      launched: false,
      mode: 'failed',
      uiState: 'Call Failed',
      canDirectCall: false,
      audioInjectionSupported: false,
      message: HOSPITAL_PHONE_MISSING_LABEL,
    };
  }

  const now = Date.now();
  if (now - lastCallTimestampMs < CALL_COOLDOWN_MS) {
    return {
      launched: false,
      mode: 'debounced',
      uiState: 'Calling',
      canDirectCall: getRememberedCallPermissionGranted(),
      audioInjectionSupported: false,
      message: 'Call already initiated. Please wait.',
    };
  }
  lastCallTimestampMs = now;

  if (!nativeAvailable) {
    try {
      if (typeof window !== 'undefined' && window.location) {
        window.location.href = `tel:${cleanNumber}`;
      }
      return {
        launched: true,
        mode: 'web_tel',
        uiState: 'Manual Message Required',
        canDirectCall: false,
        audioInjectionSupported: false,
        message: `Opening phone dialer for ${cleanNumber}. Read the village message aloud.`,
      };
    } catch (err) {
      return {
        launched: false,
        mode: 'failed',
        uiState: 'Call Failed',
        canDirectCall: false,
        audioInjectionSupported: false,
        message: err instanceof Error ? err.message : 'Unable to launch phone dialer.',
      };
    }
  }

  try {
    const res = await plugin.callHospital({ phoneNumber: cleanNumber, simSlotIndex });
    setRememberedCallPermissionGranted(Boolean(res.canDirectCall));

    let uiState: SimEmergencyCallState = 'Call Failed';
    if (res.mode === 'direct_call') {
      uiState = 'Manual Message Required';
    } else if (res.mode === 'dialer_fallback') {
      uiState = 'Permission Required';
    } else if (res.mode === 'no_cellular_service') {
      uiState = 'No Cellular Service';
    } else if (res.mode === 'debounced') {
      uiState = 'Calling';
    }

    return {
      launched: res.launched,
      mode: res.mode,
      uiState,
      canDirectCall: res.canDirectCall,
      audioInjectionSupported: Boolean(res.audioInjectionSupported),
      permissionStatus: res.permissionStatus,
      message: res.message,
    };
  } catch (err) {
    return {
      launched: false,
      mode: 'failed',
      uiState: 'Call Failed',
      canDirectCall: false,
      audioInjectionSupported: false,
      message: err instanceof Error ? err.message : 'Unable to initiate SIM call.',
    };
  }
}
