import { Capacitor, registerPlugin } from '@capacitor/core';
import { getConfiguredHospitalPhone, HOSPITAL_PHONE_MISSING_LABEL, normalizeDialablePhone } from '../../config/emergencyContacts';
import { buildEmergencyVoiceScript, EmergencyVoiceScriptInput } from '../../utils/emergencyVoiceScript';
import { AutomatedCallLifecycleStatus, AutomatedCallUiUpdate } from './automatedVoiceCallService';

export type GsmGatewayUiState =
  | 'Disconnected'
  | 'Scanning'
  | 'Connecting'
  | 'Connected'
  | 'SIM Not Ready'
  | 'Network Unavailable'
  | 'Calling'
  | 'Playing Emergency Message'
  | 'Completed'
  | 'Failed';

export interface GsmGatewayStatus {
  connected: boolean;
  gatewayId: string | null;
  simReady: boolean;
  networkReady: boolean;
  batteryPercent: number | null;
  uiState: GsmGatewayUiState;
  note?: string;
}

export interface GsmGatewayEmergencyRequest {
  requestId: string;
  userInitiated: boolean;
  hospitalNumber: string;
  caseInput: EmergencyVoiceScriptInput;
}

export interface GsmGatewayTransport {
  getStatus(): Promise<GsmGatewayStatus>;
  scanAndConnect?(onStateChange?: (state: GsmGatewayUiState) => void): Promise<GsmGatewayStatus>;
  sendEmergencyCall(
    req: GsmGatewayEmergencyRequest,
    onStatusUpdate?: (update: AutomatedCallUiUpdate) => void,
  ): Promise<AutomatedCallUiUpdate>;
}

interface GsmGatewayNativePlugin {
  getBluetoothPermissionStatus(): Promise<{ granted: boolean }>;
  requestBluetoothPermission(): Promise<{ granted: boolean }>;
  scanGateways(): Promise<{ gateways: Array<{ address: string; name: string; bonded: boolean }> }>;
  pairAndConnect(options: { address: string }): Promise<{ connected: boolean; bonded: boolean; gatewayId: string }>;
  getGatewayStatus(): Promise<{
    connected: boolean;
    gatewayId: string | null;
    simReady: boolean;
    networkReady: boolean;
    batteryPercent?: number | null;
    note?: string;
  }>;
  sendEncryptedEmergencyCall(options: { frameJson: string }): Promise<{ ack: boolean; gatewayId: string }>;
}

const GsmGatewayPlugin = registerPlugin<GsmGatewayNativePlugin>('GsmGateway');

export function isGsmGatewayNativeAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('GsmGateway');
  } catch {
    return false;
  }
}

export function deriveGatewayUiState(params: {
  connected: boolean;
  simReady: boolean;
  networkReady: boolean;
}): GsmGatewayUiState {
  if (!params.connected) return 'Disconnected';
  if (!params.simReady) return 'SIM Not Ready';
  if (!params.networkReady) return 'Network Unavailable';
  return 'Connected';
}

export class NativeBleGsmGatewayTransport implements GsmGatewayTransport {
  async getStatus(): Promise<GsmGatewayStatus> {
    if (!isGsmGatewayNativeAvailable()) {
      return {
        connected: false,
        gatewayId: null,
        simReady: false,
        networkReady: false,
        batteryPercent: null,
        uiState: 'Disconnected',
        note: 'BLE GSM gateway plugin unavailable on web.',
      };
    }
    try {
      const res = await GsmGatewayPlugin.getGatewayStatus();
      const connected = Boolean(res.connected);
      const simReady = Boolean(res.simReady);
      const networkReady = Boolean(res.networkReady);
      return {
        connected,
        gatewayId: res.gatewayId ?? null,
        simReady,
        networkReady,
        batteryPercent: res.batteryPercent ?? null,
        uiState: deriveGatewayUiState({ connected, simReady, networkReady }),
        note: res.note,
      };
    } catch {
      return {
        connected: false,
        gatewayId: null,
        simReady: false,
        networkReady: false,
        batteryPercent: null,
        uiState: 'Disconnected',
        note: 'No physical GSM gateway connected.',
      };
    }
  }

  async scanAndConnect(onStateChange?: (state: GsmGatewayUiState) => void): Promise<GsmGatewayStatus> {
    if (!isGsmGatewayNativeAvailable()) {
      onStateChange?.('Disconnected');
      return this.getStatus();
    }
    try {
      const perm = await GsmGatewayPlugin.getBluetoothPermissionStatus();
      if (!perm.granted) {
        const req = await GsmGatewayPlugin.requestBluetoothPermission();
        if (!req.granted) {
          onStateChange?.('Disconnected');
          return this.getStatus();
        }
      }
      onStateChange?.('Scanning');
      const found = await GsmGatewayPlugin.scanGateways();
      if (!found.gateways || found.gateways.length === 0) {
        onStateChange?.('Disconnected');
        return {
          connected: false,
          gatewayId: null,
          simReady: false,
          networkReady: false,
          batteryPercent: null,
          uiState: 'Disconnected',
          note: 'No MedShield BLE GSM gateway found nearby.',
        };
      }
      onStateChange?.('Connecting');
      await GsmGatewayPlugin.pairAndConnect({ address: found.gateways[0].address });
      const status = await this.getStatus();
      onStateChange?.(status.uiState);
      return status;
    } catch {
      onStateChange?.('Failed');
      return this.getStatus();
    }
  }

  async sendEmergencyCall(
    req: GsmGatewayEmergencyRequest,
    onStatusUpdate?: (update: AutomatedCallUiUpdate) => void,
  ): Promise<AutomatedCallUiUpdate> {
    if (!req.userInitiated) {
      const blocked: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'rejected',
        uiMessage: 'Failed: Explicit user tap required.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(blocked);
      return blocked;
    }

    const status = await this.getStatus();
    if (!status.connected || !status.simReady || !status.networkReady) {
      const reason =
        status.uiState === 'SIM Not Ready'
          ? 'SIM Not Ready on GSM gateway. Use Call Manually or Open SMS.'
          : status.uiState === 'Network Unavailable'
            ? 'Network Unavailable on GSM gateway. Use Call Manually or Open SMS.'
            : 'Disconnected: No offline BLE GSM gateway connected. Use Call Manually or Open SMS.';
      const unavail: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'offline_unreachable',
        uiMessage: reason,
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(unavail);
      return unavail;
    }

    const scriptRes = buildEmergencyVoiceScript(req.caseInput);
    if (!scriptRes.supported) {
      const u: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'unsupported_language',
        uiMessage: scriptRes.unsupportedReason || 'Unsupported language.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(u);
      return u;
    }

    const frameJson = JSON.stringify({
      v: '1',
      request_id: req.requestId,
      hospital_number: req.hospitalNumber,
      language: scriptRes.language,
      voice_script: scriptRes.script,
      village: req.caseInput.village || null,
      danger_sign: req.caseInput.dangerSign || null,
      user_initiated: req.userInitiated,
    });

    try {
      await GsmGatewayPlugin.sendEncryptedEmergencyCall({ frameJson });
      const u: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'initiated',
        uiMessage: 'Calling',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: false,
        voiceScript: scriptRes.script,
      };
      onStatusUpdate?.(u);
      return u;
    } catch (err) {
      const u: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'offline_unreachable',
        uiMessage:
          err instanceof Error
            ? `Failed: ${err.message}`
            : 'Failed: Offline GSM gateway unreachable. Use Call Manually or Open SMS.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
        voiceScript: scriptRes.script,
      };
      onStatusUpdate?.(u);
      return u;
    }
  }
}

export class SimulatedBleGsmGatewayTransport implements GsmGatewayTransport {
  public connected: boolean;
  public simReady: boolean;
  public networkReady: boolean;
  public batteryPercent: number;
  public simulatedOutcome: 'success' | 'busy' | 'no_answer' | 'network_failure' | 'connection_lost' | 'playback_failed';
  public seenRequestIds = new Set<string>();
  public callsPlaced = 0;

  constructor(opts?: {
    connected?: boolean;
    simReady?: boolean;
    networkReady?: boolean;
    batteryPercent?: number;
    simulatedOutcome?: 'success' | 'busy' | 'no_answer' | 'network_failure' | 'connection_lost' | 'playback_failed';
  }) {
    this.connected = opts?.connected ?? true;
    this.simReady = opts?.simReady ?? true;
    this.networkReady = opts?.networkReady ?? true;
    this.batteryPercent = opts?.batteryPercent ?? 85;
    this.simulatedOutcome = opts?.simulatedOutcome ?? 'success';
  }

  async getStatus(): Promise<GsmGatewayStatus> {
    return {
      connected: this.connected,
      gatewayId: this.connected ? 'medshield-gw-sim-01' : null,
      simReady: this.simReady,
      networkReady: this.networkReady,
      batteryPercent: this.connected ? this.batteryPercent : null,
      uiState: deriveGatewayUiState({
        connected: this.connected,
        simReady: this.simReady,
        networkReady: this.networkReady,
      }),
      note: this.connected ? 'Simulated BLE GSM gateway' : 'Disconnected',
    };
  }

  async scanAndConnect(onStateChange?: (state: GsmGatewayUiState) => void): Promise<GsmGatewayStatus> {
    onStateChange?.('Scanning');
    onStateChange?.('Connecting');
    this.connected = true;
    const status = await this.getStatus();
    onStateChange?.(status.uiState);
    return status;
  }

  async sendEmergencyCall(
    req: GsmGatewayEmergencyRequest,
    onStatusUpdate?: (update: AutomatedCallUiUpdate) => void,
  ): Promise<AutomatedCallUiUpdate> {
    if (!req.userInitiated) {
      const blocked: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'rejected',
        uiMessage: 'Failed: Explicit user tap required.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(blocked);
      return blocked;
    }

    if (!this.connected) {
      const lost: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'offline_unreachable',
        uiMessage: 'Disconnected: GSM gateway unavailable over Bluetooth. Use Call Manually or Open SMS.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(lost);
      return lost;
    }

    if (!this.simReady) {
      const noSim: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'network_failure',
        uiMessage: 'SIM Not Ready on GSM gateway. Use Call Manually or Open SMS.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(noSim);
      return noSim;
    }

    if (!this.networkReady) {
      const noNet: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'network_failure',
        uiMessage: 'Network Unavailable on GSM gateway. Use Call Manually or Open SMS.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
      };
      onStatusUpdate?.(noNet);
      return noNet;
    }

    if (this.seenRequestIds.has(req.requestId)) {
      const dup: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'disconnected',
        uiMessage: 'Duplicate call request ignored.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: false,
      };
      return dup;
    }
    this.seenRequestIds.add(req.requestId);
    this.callsPlaced += 1;

    const scriptRes = buildEmergencyVoiceScript(req.caseInput);
    const emit = (status: AutomatedCallLifecycleStatus, uiMessage: string, extra?: Partial<AutomatedCallUiUpdate>) => {
      const u: AutomatedCallUiUpdate = {
        callId: `gw-${req.requestId}`,
        requestId: req.requestId,
        status,
        uiMessage,
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: false,
        voiceScript: scriptRes.script,
        ...extra,
      };
      onStatusUpdate?.(u);
      return u;
    };

    emit('initiated', 'Calling');
    if (this.simulatedOutcome === 'connection_lost') {
      return emit('offline_unreachable', 'Failed: Bluetooth connection lost during call.', {
        canManualCallFallback: true,
      });
    }
    if (this.simulatedOutcome === 'playback_failed') {
      emit('answered', 'Connected');
      emit('playing_message', 'Playing Emergency Message');
      return emit('provider_failure', 'Failed: Audio playback failed before completion.', {
        canManualCallFallback: true,
      });
    }
    if (this.simulatedOutcome !== 'success') {
      return emit(this.simulatedOutcome, 'Failed: Call did not connect.', { canManualCallFallback: true });
    }

    emit('answered', 'Connected');
    emit('playing_message', 'Playing Emergency Message');
    emit('playback_completed', 'Playing Emergency Message', { playbackConfirmed: true });
    return emit('disconnected', 'Completed: Emergency message delivered by voice.', {
      playbackConfirmed: true,
      autoDisconnected: true,
    });
  }
}

export class OfflineGsmGatewayClient {
  constructor(private transport: GsmGatewayTransport = new NativeBleGsmGatewayTransport()) {}

  setTransport(next: GsmGatewayTransport): void {
    this.transport = next;
  }

  getStatus(): Promise<GsmGatewayStatus> {
    return this.transport.getStatus();
  }

  scanAndConnect(onStateChange?: (state: GsmGatewayUiState) => void): Promise<GsmGatewayStatus> {
    if (this.transport.scanAndConnect) {
      return this.transport.scanAndConnect(onStateChange);
    }
    return this.getStatus();
  }

  sendEmergencyCall(
    req: Omit<GsmGatewayEmergencyRequest, 'hospitalNumber'> & { hospitalNumber?: string },
    onStatusUpdate?: (update: AutomatedCallUiUpdate) => void,
  ): Promise<AutomatedCallUiUpdate> {
    const hospitalNumber = normalizeDialablePhone(req.hospitalNumber || getConfiguredHospitalPhone());
    if (!hospitalNumber) {
      const missingUpdate: AutomatedCallUiUpdate = {
        requestId: req.requestId,
        status: 'rejected',
        uiMessage: HOSPITAL_PHONE_MISSING_LABEL,
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: false,
      };
      onStatusUpdate?.(missingUpdate);
      return Promise.resolve(missingUpdate);
    }
    return this.transport.sendEmergencyCall(
      {
        ...req,
        hospitalNumber,
      },
      onStatusUpdate,
    );
  }
}

export const offlineGsmGatewayClient = new OfflineGsmGatewayClient();
