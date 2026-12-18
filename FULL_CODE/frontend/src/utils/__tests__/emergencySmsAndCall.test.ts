import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatMessage } from '../../components/dashboard/ChatMessage';
import { HOSPITAL_PHONE_MISSING_LABEL, HOSPITAL_PHONE_STORAGE_KEY, SAMPLE_HOSPITAL_PHONE } from '../../config/emergencyContacts';
import {
  callHospitalDirect,
  EmergencyCallNativePlugin,
  getRememberedCallPermissionGranted,
  requestCallPermissionOnce,
  resetEmergencyCallDebounceForTests,
} from '../../services/phone/emergencyCallService';
import { ChatMessageItem } from '../../types/domain';
import { buildCaseEmergencySms, buildEmergencySmsLaunchUri } from '../referralSms';

describe('Case-Specific Emergency SMS & Direct Hospital Call', () => {
  beforeEach(() => {
    resetEmergencyCallDebounceForTests();
    vi.unstubAllGlobals();
  });

  it('1 & 9. generates case-specific emergency SMS reflecting detected danger signs and verified fields', () => {
    const smsPreg = buildCaseEmergencySms({
      patientName: 'Sita Devi',
      ageDays: 26 * 365,
      village: 'Belwadi Tola',
      sectionIds: ['ESC-2.1'],
      measurements: 'BP 160/100',
      ashaContact: '9876543210',
      language: 'english',
    });

    expect(smsPreg).toContain('EMERGENCY — MedShield');
    expect(smsPreg).toContain('Patient: Sita Devi, 26 yrs');
    expect(smsPreg).toContain('Location: Belwadi Tola');
    expect(smsPreg).toContain('Danger sign: Pregnancy bleeding danger sign (ESC-2.1)');
    expect(smsPreg).toContain('Readings: BP 160/100');
    expect(smsPreg).toContain('ASHA: 9876543210');

    const smsNewborn = buildCaseEmergencySms({
      memberId: 'M-1042',
      ageDays: 10,
      sectionIds: ['ESC-4.3'],
      language: 'english',
    });
    expect(smsNewborn).toContain('Patient: ID M-1042, 10d');
    expect(smsNewborn).toContain('Danger sign: Newborn hypothermia / cold baby (ESC-4.3)');
  });

  it('2. pre-fills recipient and case-specific message in Open SMS URI without auto-sending', () => {
    const body = buildCaseEmergencySms({
      patientName: 'Lakshmi',
      village: 'Kesarganj',
      sectionIds: ['ESC-5.2'],
      language: 'english',
    });
    const uri = buildEmergencySmsLaunchUri(body, '0000000000');
    expect(uri.startsWith('sms:0000000000?body=')).toBe(true);
    expect(decodeURIComponent(uri.split('?body=')[1])).toBe(body);
  });

  it('3 & 7. initiates direct hospital call via native plugin and blocks rapid duplicate taps', async () => {
    const mockPlugin: EmergencyCallNativePlugin = {
      getCallPermissionStatus: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      requestCallPermission: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      getSimAndCellularStatus: vi.fn(),
      openAppSettings: vi.fn(async () => ({ opened: true })),
      callHospital: vi.fn(async ({ phoneNumber }) => ({
        launched: true,
        mode: 'direct_call' as const,
        canDirectCall: true,
        permissionStatus: 'granted' as const,
        message: `Calling ${phoneNumber}...`,
      })),
    };

    const first = await callHospitalDirect('0000000000', mockPlugin, true);
    expect(first.launched).toBe(true);
    expect(first.mode).toBe('direct_call');
    expect(mockPlugin.callHospital).toHaveBeenCalledTimes(1);
    expect(mockPlugin.callHospital).toHaveBeenCalledWith({ phoneNumber: '0000000000' });

    const second = await callHospitalDirect('0000000000', mockPlugin, true);
    expect(second.launched).toBe(false);
    expect(second.mode).toBe('debounced');
    expect(mockPlugin.callHospital).toHaveBeenCalledTimes(1);
  });

  it('4. remembers granted CALL_PHONE permission and does not repeatedly prompt', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });

    const mockPlugin: EmergencyCallNativePlugin = {
      getCallPermissionStatus: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      requestCallPermission: vi.fn(async () => ({ status: 'granted' as const, canDirectCall: true })),
      getSimAndCellularStatus: vi.fn(),
      openAppSettings: vi.fn(async () => ({ opened: true })),
      callHospital: vi.fn(async () => ({
        launched: true,
        mode: 'direct_call' as const,
        canDirectCall: true,
        message: 'Calling...',
      })),
    };

    const res = await requestCallPermissionOnce(mockPlugin, true);
    expect(res.canDirectCall).toBe(true);
    expect(mockPlugin.requestCallPermission).not.toHaveBeenCalled();
    expect(getRememberedCallPermissionGranted()).toBe(true);
  });

  it('5 & 6. falls back safely to ACTION_DIAL when CALL_PHONE is denied or revoked', async () => {
    const mockPlugin: EmergencyCallNativePlugin = {
      getCallPermissionStatus: vi.fn(async () => ({ status: 'denied' as const, canDirectCall: false })),
      requestCallPermission: vi.fn(async () => ({ status: 'denied' as const, canDirectCall: false })),
      getSimAndCellularStatus: vi.fn(),
      openAppSettings: vi.fn(async () => ({ opened: true })),
      callHospital: vi.fn(async () => ({
        launched: true,
        mode: 'dialer_fallback' as const,
        canDirectCall: false,
        permissionStatus: 'denied' as const,
        message: 'Phone call permission is not granted. Opened the Android dialer instead.',
      })),
    };

    const outcome = await callHospitalDirect('0000000000', mockPlugin, true);
    expect(outcome.launched).toBe(true);
    expect(outcome.mode).toBe('dialer_fallback');
    expect(outcome.canDirectCall).toBe(false);
    expect(outcome.message).toContain('dialer');
  });

  it('8. omits unavailable optional fields instead of emitting blank placeholders', () => {
    const minimalSms = buildCaseEmergencySms({
      sectionIds: ['ESC-1.1'],
      language: 'english',
    });

    expect(minimalSms).toContain('EMERGENCY — MedShield');
    expect(minimalSms).toContain('Danger sign: Immediate emergency referral required (ESC-1.1)');
    expect(minimalSms).not.toContain('Patient:');
    expect(minimalSms).not.toContain('Location:');
    expect(minimalSms).not.toContain('Readings:');
    expect(minimalSms).not.toContain('ASHA:');
    expect(minimalSms).not.toContain('undefined');
    expect(minimalSms).not.toContain('null');
  });

  it('10. generates localized emergency SMS for Telugu, Hindi, Hinglish, Tenglish, and English', () => {
    const base = {
      patientName: 'Rani',
      village: 'Amrapur',
      sectionIds: ['ESC-2.2'],
      ashaContact: '9988776655',
    };

    const te = buildCaseEmergencySms({ ...base, language: 'telugu_script' });
    const hi = buildCaseEmergencySms({ ...base, language: 'hindi_script' });
    const hg = buildCaseEmergencySms({ ...base, language: 'hinglish' });
    const tg = buildCaseEmergencySms({ ...base, language: 'tenglish' });
    const en = buildCaseEmergencySms({ ...base, language: 'english' });

    expect(te).toContain('అత్యవసర సమాచారం');
    expect(te).toContain('దయచేసి తక్షణ వైద్య పరీక్షకు ఏర్పాట్లు చేయండి.');
    expect(hi).toContain('आपातकाल');
    expect(hi).toContain('कृपया तुरंत चिकित्सकीय जांच की व्यवस्था करें।');
    expect(hg).toContain('Khatre ka lakshan');
    expect(hg).toContain('Kripya turant medical jaanch ki vyavastha karein.');
    expect(tg).toContain('Dayachesi ventane medical assessment erpatu cheyandi.');
    expect(en).toContain('Please arrange urgent medical assessment.');
  });

  it('11. renders Open SMS and Call Hospital only on emergency messages, never on non-emergency messages', () => {
    expect(SAMPLE_HOSPITAL_PHONE).toBe('');
    const emergencyMsg: ChatMessageItem = {
      id: 'm-esc',
      sender: 'assistant',
      text: 'REFER IMMEDIATELY to Chandrapuri District Hospital (call 108/102).',
      timestamp: '2026-10-26T09:00:00Z',
      cited_section_ids: ['ESC-2.1'],
      escalate: true,
      refused: false,
      metadata: {
        detected_language: 'english',
      },
    };
    const emptyConfigHtml = renderToStaticMarkup(React.createElement(ChatMessage, { message: emergencyMsg }));
    expect(emptyConfigHtml).toContain(HOSPITAL_PHONE_MISSING_LABEL);
    expect(emptyConfigHtml).not.toContain('sms:');

    const store = new Map<string, string>([[HOSPITAL_PHONE_STORAGE_KEY, '0000000000']]);
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });
    const emergencyHtml = renderToStaticMarkup(React.createElement(ChatMessage, { message: emergencyMsg }));
    expect(emergencyHtml).toContain('Open SMS');
    expect(emergencyHtml).toContain('Call Hospital (SIM)');
    expect(emergencyHtml).not.toContain('Simulate Voice Call');
    expect(emergencyHtml).toContain('0000000000');

    const normalMsg: ChatMessageItem = {
      id: 'm-norm',
      sender: 'assistant',
      text: '3rd ANC check-up is between 28 and 34 weeks (ANC-1.2).',
      timestamp: '2026-10-26T09:01:00Z',
      cited_section_ids: ['ANC-1.2'],
      escalate: false,
      refused: false,
    };
    const normalHtml = renderToStaticMarkup(React.createElement(ChatMessage, { message: normalMsg }));
    expect(normalHtml).not.toContain('Open SMS');
    expect(normalHtml).not.toContain('Call Hospital');
  });
});
