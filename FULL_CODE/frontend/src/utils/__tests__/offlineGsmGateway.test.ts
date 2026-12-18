import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_HOSPITAL_PHONE } from '../../config/emergencyContacts';
import { AutomatedCallUiUpdate } from '../../services/phone/automatedVoiceCallService';
import {
  GsmGatewayUiState,
  OfflineGsmGatewayClient,
  SimulatedBleGsmGatewayTransport,
} from '../../services/phone/offlineGsmGatewayService';

describe('Offline BLE-Only GSM Gateway Client & Simulated Transport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses fake test hospital number 0000000000, refuses empty default, makes ZERO network/API calls, and emits all lifecycle states', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    expect(SAMPLE_HOSPITAL_PHONE).toBe('');
    const transport = new SimulatedBleGsmGatewayTransport({
      connected: false,
      simReady: true,
      networkReady: true,
      batteryPercent: 88,
    });
    const client = new OfflineGsmGatewayClient(transport);

    const initialStatus = await client.getStatus();
    expect(initialStatus.uiState).toBe('Disconnected');

    const scanStates: GsmGatewayUiState[] = [];
    const connectedStatus = await client.scanAndConnect((s) => scanStates.push(s));
    expect(scanStates).toEqual(['Scanning', 'Connecting', 'Connected']);
    expect(connectedStatus.uiState).toBe('Connected');

    const missingRes = await client.sendEmergencyCall({
      requestId: 'ble-req-missing',
      userInitiated: true,
      caseInput: {
        patientName: 'Sita Devi',
        village: 'Belwadi Tola',
        sectionIds: ['ESC-2.1'],
        language: 'english',
      },
    });
    expect(missingRes.status).toBe('rejected');
    expect(missingRes.uiMessage).toContain('Set the hospital number in Settings');

    const updates: AutomatedCallUiUpdate[] = [];
    const res = await client.sendEmergencyCall(
      {
        requestId: 'ble-req-1',
        userInitiated: true,
        hospitalNumber: '0000000000',
        caseInput: {
          patientName: 'Sita Devi',
          village: 'Belwadi Tola',
          sectionIds: ['ESC-2.1'],
          language: 'english',
        },
      },
      (u) => updates.push(u),
    );

    expect(updates.map((u) => u.uiMessage)).toEqual([
      'Calling',
      'Connected',
      'Playing Emergency Message',
      'Playing Emergency Message',
      'Completed: Emergency message delivered by voice.',
    ]);
    expect(res.playbackConfirmed).toBe(true);
    expect(res.autoDisconnected).toBe(true);
    expect(transport.callsPlaced).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Duplicate request blocked
    await client.sendEmergencyCall({
      requestId: 'ble-req-1',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Belwadi Tola', sectionIds: ['ESC-2.1'], language: 'english' },
    });
    expect(transport.callsPlaced).toBe(1);
  });

  it('handles Disconnected, SIM Not Ready, Network Unavailable, playback failure, and busy fallback', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const transport = new SimulatedBleGsmGatewayTransport({ connected: false });
    const client = new OfflineGsmGatewayClient(transport);

    const lost = await client.sendEmergencyCall({
      requestId: 'ble-lost',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.2'], language: 'telugu_script' },
    });
    expect(lost.status).toBe('offline_unreachable');
    expect(lost.uiMessage).toContain('Disconnected');
    expect(lost.playbackConfirmed).toBe(false);
    expect(lost.canManualCallFallback).toBe(true);

    // Reconnect with missing SIM
    transport.connected = true;
    transport.simReady = false;
    expect((await client.getStatus()).uiState).toBe('SIM Not Ready');
    const noSim = await client.sendEmergencyCall({
      requestId: 'ble-nosim',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.2'], language: 'telugu_script' },
    });
    expect(noSim.status).toBe('network_failure');
    expect(noSim.uiMessage).toContain('SIM Not Ready');
    expect(noSim.canManualCallFallback).toBe(true);

    // SIM ready but network unavailable
    transport.simReady = true;
    transport.networkReady = false;
    expect((await client.getStatus()).uiState).toBe('Network Unavailable');
    const noNet = await client.sendEmergencyCall({
      requestId: 'ble-nonet',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.2'], language: 'telugu_script' },
    });
    expect(noNet.uiMessage).toContain('Network Unavailable');
    expect(noNet.canManualCallFallback).toBe(true);

    // Network ready, playback failure
    transport.networkReady = true;
    transport.simulatedOutcome = 'playback_failed';
    const playFail = await client.sendEmergencyCall({
      requestId: 'ble-playfail',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.2'], language: 'telugu_script' },
    });
    expect(playFail.playbackConfirmed).toBe(false);
    expect(playFail.uiMessage).toContain('Failed');
    expect(playFail.canManualCallFallback).toBe(true);

    // Busy hospital
    transport.simulatedOutcome = 'busy';
    const busy = await client.sendEmergencyCall({
      requestId: 'ble-busy',
      userInitiated: true,
      hospitalNumber: '0000000000',
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.2'], language: 'telugu_script' },
    });
    expect(busy.status).toBe('busy');
    expect(busy.playbackConfirmed).toBe(false);
    expect(busy.canManualCallFallback).toBe(true);

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
