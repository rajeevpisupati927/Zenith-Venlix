import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AutomatedCallUiUpdate,
  initiateAutomatedEmergencyCall,
  resetAutomatedVoiceCallStateForTests,
} from '../../services/phone/automatedVoiceCallService';
import { buildEmergencyVoiceScript } from '../emergencyVoiceScript';

describe('Automated Emergency Voice Call Service & Script Builder', () => {
  beforeEach(() => {
    resetAutomatedVoiceCallStateForTests();
  });

  it('generates localized voice script with village, danger sign, and omits missing fields', () => {
    const en = buildEmergencyVoiceScript({
      patientName: 'Sita',
      ageLabel: '25 yrs',
      village: 'Belwadi Tola',
      sectionIds: ['ESC-2.1'],
      verifiedDetails: 'BP 160/100',
      ashaContact: '9876543210',
      language: 'english',
    });
    expect(en.supported).toBe(true);
    expect(en.ttsLocale).toBe('en-IN');
    expect(en.script).toContain('Belwadi Tola');
    expect(en.script).toContain('ESC-2.1');
    expect(en.script).toContain('BP 160/100');

    const te = buildEmergencyVoiceScript({
      village: 'Amrapur',
      sectionIds: ['ESC-5.2'],
      language: 'telugu_script',
    });
    expect(te.supported).toBe(true);
    expect(te.ttsLocale).toBe('te-IN');
    expect(te.script).toContain('Amrapur');
    expect(te.script).not.toContain('వయసు');

    const bad = buildEmergencyVoiceScript({
      village: 'Amrapur',
      sectionIds: ['ESC-2.1'],
      language: 'tamil_script',
    });
    expect(bad.supported).toBe(false);
  });

  it('rejects automatic calls when userInitiated is false', async () => {
    const fetchMock = vi.fn();
    const res = await initiateAutomatedEmergencyCall({
      userInitiated: false,
      caseInput: { village: 'Amrapur', sectionIds: ['ESC-2.1'], language: 'english' },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(res.status).toBe('rejected');
    expect(res.playbackConfirmed).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports lifecycle updates through answered -> speaking -> delivered on mock provider', async () => {
    let pollStep = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/initiate')) {
        return new Response(
          JSON.stringify({
            call_id: 'ecall-1',
            request_id: 'req-1',
            destination: '0000000000',
            provider: 'mock',
            language: 'english',
            tts_locale: 'en-IN',
            voice_script: 'Emergency alert from MedShield...',
            status: 'answered',
            playback_confirmed: false,
            auto_disconnected: false,
          }),
          { status: 200 },
        );
      }
      pollStep += 1;
      if (pollStep === 1) {
        return new Response(
          JSON.stringify({
            call_id: 'ecall-1',
            request_id: 'req-1',
            destination: '0000000000',
            provider: 'mock',
            language: 'english',
            tts_locale: 'en-IN',
            voice_script: 'Emergency alert from MedShield...',
            status: 'playing_message',
            playback_confirmed: false,
            auto_disconnected: false,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          call_id: 'ecall-1',
          request_id: 'req-1',
          destination: '0000000000',
          provider: 'mock',
          language: 'english',
          tts_locale: 'en-IN',
          voice_script: 'Emergency alert from MedShield...',
          status: 'disconnected',
          playback_confirmed: true,
          auto_disconnected: true,
        }),
        { status: 200 },
      );
    });

    const updates: AutomatedCallUiUpdate[] = [];
    const finalRes = await initiateAutomatedEmergencyCall({
      userInitiated: true,
      requestId: 'req-1',
      destination: '0000000000',
      caseInput: { village: 'Belwadi Tola', sectionIds: ['ESC-2.1'], language: 'english' },
      onStatusUpdate: (u) => updates.push(u),
      fetchImpl: fetchMock as unknown as typeof fetch,
      baseUrl: 'http://127.0.0.1:8001',
    });

    expect(updates.map((u) => u.uiMessage)).toEqual([
      'Calling hospital...',
      'Hospital connected.',
      'Speaking emergency details...',
      'Emergency message delivered by voice.',
    ]);
    expect(finalRes.playbackConfirmed).toBe(true);
    expect(finalRes.autoDisconnected).toBe(true);
  });

  it('never fakes Delivered when provider is unconfigured or offline', async () => {
    const unconfFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          call_id: 'ecall-2',
          request_id: 'req-2',
          destination: '0000000000',
          provider: 'unconfigured',
          language: 'english',
          tts_locale: 'en-IN',
          voice_script: 'Emergency alert...',
          status: 'provider_unconfigured',
          playback_confirmed: false,
          auto_disconnected: false,
        }),
        { status: 200 },
      ),
    );

    const resUnconf = await initiateAutomatedEmergencyCall({
      userInitiated: true,
      destination: '0000000000',
      caseInput: { village: 'Kesarganj', sectionIds: ['ESC-2.7'], language: 'english' },
      fetchImpl: unconfFetch as unknown as typeof fetch,
      baseUrl: 'http://127.0.0.1:8001',
    });
    expect(resUnconf.status).toBe('provider_unconfigured');
    expect(resUnconf.playbackConfirmed).toBe(false);
    expect(resUnconf.canManualCallFallback).toBe(true);
    expect(resUnconf.uiMessage).not.toContain('delivered');

    const offlineFetch = vi.fn(async () => {
      throw new Error('Network unreachable');
    });
    const resOffline = await initiateAutomatedEmergencyCall({
      userInitiated: true,
      destination: '0000000000',
      caseInput: { village: 'Kesarganj', sectionIds: ['ESC-2.7'], language: 'english' },
      fetchImpl: offlineFetch as unknown as typeof fetch,
      baseUrl: 'http://127.0.0.1:8001',
    });
    expect(resOffline.status).toBe('offline_unreachable');
    expect(resOffline.playbackConfirmed).toBe(false);
    expect(resOffline.canManualCallFallback).toBe(true);
  });
});
