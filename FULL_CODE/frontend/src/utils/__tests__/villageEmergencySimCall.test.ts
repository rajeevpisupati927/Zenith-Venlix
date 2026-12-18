import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_HOSPITAL_LABEL, SAMPLE_HOSPITAL_PHONE } from '../../config/emergencyContacts';
import {
  callHospitalDirect,
  EmergencyCallNativePlugin,
  resetEmergencyCallDebounceForTests,
} from '../../services/phone/emergencyCallService';
import {
  ASHA_ASSIGNED_VILLAGES,
  CHANDRAPURI_VILLAGES,
  clearPersistedConfirmedVillage,
  persistConfirmedVillage,
  resolveEmergencyVillageAndMessage,
  VILLAGE_EMERGENCY_MESSAGES,
} from '../villageEmergencyMessages';

describe('ASHA SIM Emergency Calling & Six Village Messages', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    resetEmergencyCallDebounceForTests();
    storageMap.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => storageMap.set(k, v),
        removeItem: (k: string) => storageMap.delete(k),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores all six exact village-specific static emergency messages locally', () => {
    expect(CHANDRAPURI_VILLAGES).toEqual([
      'Amrapur',
      'Belwadi Tola',
      'Kesarganj',
      'Dhanpura',
      'Navagaon Khurd',
      'Sitapahari',
    ]);
    for (const village of CHANDRAPURI_VILLAGES) {
      expect(VILLAGE_EMERGENCY_MESSAGES[village]).toBe(
        `It's an emergency in ${village} village. Immediate assistance is required.`,
      );
    }
  });

  it('maps all five authoritative ASHA workers and requires confirmation for multi-village ASHA-KQXR', () => {
    expect(Object.keys(ASHA_ASSIGNED_VILLAGES)).toHaveLength(5);

    // Single-village ASHAs resolve deterministically
    expect(resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-096P' }).village).toBe('Amrapur');
    expect(resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-RRR5' }).village).toBe('Belwadi Tola');
    expect(resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-YFK5' }).village).toBe('Kesarganj');
    expect(resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-L9R8' }).village).toBe('Dhanpura');

    // Multi-village ASHA-KQXR (Navagaon Khurd & Sitapahari) must NOT guess a random/default village
    const ambiguous = resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-KQXR' });
    expect(ambiguous.resolved).toBe(false);
    expect(ambiguous.requiresConfirmation).toBe(true);
    expect(ambiguous.candidateVillages).toEqual(['Navagaon Khurd', 'Sitapahari']);
    expect(ambiguous.message).toBeNull();

    // Household village resolves unambiguously even for multi-village ASHA
    const fromHousehold = resolveEmergencyVillageAndMessage({
      ashaId: 'ASHA-KQXR',
      householdVillage: 'Sitapahari',
    });
    expect(fromHousehold.resolved).toBe(true);
    expect(fromHousehold.village).toBe('Sitapahari');
    expect(fromHousehold.message).toBe(VILLAGE_EMERGENCY_MESSAGES.Sitapahari);

    // Persisted confirmed village survives across calls
    persistConfirmedVillage('ASHA-KQXR', 'Navagaon Khurd');
    const persisted = resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-KQXR' });
    expect(persisted.resolved).toBe(true);
    expect(persisted.village).toBe('Navagaon Khurd');
    clearPersistedConfirmedVillage('ASHA-KQXR');
  });

  it('handles unknown ASHA/village safely without inventing defaults', () => {
    const unknown = resolveEmergencyVillageAndMessage({ ashaId: 'ASHA-UNKNOWN' });
    expect(unknown.resolved).toBe(false);
    expect(unknown.requiresConfirmation).toBe(true);
    expect(unknown.candidateVillages).toEqual([...CHANDRAPURI_VILLAGES]);
    expect(unknown.errorReason).toContain('select and confirm');
  });

  it('uses test placeholder 0000000000, refuses empty default, makes zero network calls, and supports dual-SIM & debounce', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    expect(SAMPLE_HOSPITAL_PHONE).toBe('');
    expect(SAMPLE_HOSPITAL_LABEL).toContain('Chandrapuri District Hospital');

    const mockPlugin: EmergencyCallNativePlugin = {
      getCallPermissionStatus: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      requestCallPermission: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      getSimAndCellularStatus: vi.fn(async () => ({
        telephonySupported: true,
        airplaneMode: false,
        simReady: true,
        voiceServiceAvailable: true,
        callPermissionGranted: true,
        dualSimCount: 2,
        simOptions: [
          { subId: 1, slotIndex: 1, carrierName: 'SIM 1', isDefaultVoice: true },
          { subId: 2, slotIndex: 2, carrierName: 'SIM 2', isDefaultVoice: false },
        ],
        audioInjectionSupported: false,
        audioRestrictionReason: 'Android 15 blocks third-party call uplink audio.',
      })),
      openAppSettings: vi.fn(async () => ({ opened: true })),
      callHospital: vi.fn(async () => ({
        launched: true,
        mode: 'direct_call' as const,
        canDirectCall: true,
        permissionStatus: 'granted' as const,
        audioInjectionSupported: false,
        message: 'SIM call initiated.',
      })),
    };

    const emptyRes = await callHospitalDirect('', mockPlugin, true, 2);
    expect(emptyRes.launched).toBe(false);
    expect(emptyRes.message).toBe('Set the hospital number in Settings');

    const res = await callHospitalDirect('0000000000', mockPlugin, true, 2);
    expect(res.launched).toBe(true);
    expect(res.mode).toBe('direct_call');
    expect(res.uiState).toBe('Manual Message Required');
    expect(res.audioInjectionSupported).toBe(false);
    expect(mockPlugin.callHospital).toHaveBeenCalledWith({ phoneNumber: '0000000000', simSlotIndex: 2 });

    // Rapid duplicate tap blocked
    const dup = await callHospitalDirect('0000000000', mockPlugin, true, 2);
    expect(dup.launched).toBe(false);
    expect(dup.mode).toBe('debounced');
    expect(mockPlugin.callHospital).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('handles permission denied, no cellular service, and call failure honestly', async () => {
    const deniedPlugin: EmergencyCallNativePlugin = {
      getCallPermissionStatus: vi.fn(async () => ({ status: 'denied' as const, canDirectCall: false })),
      requestCallPermission: vi.fn(async () => ({ status: 'denied' as const, canDirectCall: false })),
      getSimAndCellularStatus: vi.fn(),
      openAppSettings: vi.fn(async () => ({ opened: true })),
      callHospital: vi.fn(async () => ({
        launched: true,
        mode: 'dialer_fallback' as const,
        canDirectCall: false,
        permissionStatus: 'denied' as const,
        audioInjectionSupported: false,
        message: 'Opened dialer fallback.',
      })),
    };
    const denied = await callHospitalDirect('0000000000', deniedPlugin, true);
    expect(denied.uiState).toBe('Permission Required');
    expect(denied.mode).toBe('dialer_fallback');

    resetEmergencyCallDebounceForTests();
    const noCellPlugin: EmergencyCallNativePlugin = {
      ...deniedPlugin,
      callHospital: vi.fn(async () => ({
        launched: false,
        mode: 'no_cellular_service' as const,
        canDirectCall: true,
        audioInjectionSupported: false,
        message: 'No SIM card detected.',
      })),
    };
    const noCell = await callHospitalDirect('0000000000', noCellPlugin, true);
    expect(noCell.launched).toBe(false);
    expect(noCell.uiState).toBe('No Cellular Service');

    resetEmergencyCallDebounceForTests();
    const failPlugin: EmergencyCallNativePlugin = {
      ...deniedPlugin,
      callHospital: vi.fn(async () => {
        throw new Error('Telephony service error');
      }),
    };
    const failed = await callHospitalDirect('0000000000', failPlugin, true);
    expect(failed.launched).toBe(false);
    expect(failed.uiState).toBe('Call Failed');
  });
});
