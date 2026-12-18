import { API_CONFIG } from '../api/apiConfig';
import { getConfiguredHospitalPhone, HOSPITAL_PHONE_MISSING_LABEL, normalizeDialablePhone } from '../../config/emergencyContacts';
import { buildEmergencyVoiceScript, EmergencyVoiceScriptInput } from '../../utils/emergencyVoiceScript';

export type AutomatedCallLifecycleStatus =
  | 'initiated'
  | 'ringing'
  | 'answered'
  | 'playing_message'
  | 'playback_completed'
  | 'disconnected'
  | 'busy'
  | 'no_answer'
  | 'rejected'
  | 'network_failure'
  | 'provider_failure'
  | 'provider_unconfigured'
  | 'offline_unreachable'
  | 'unsupported_language';

export interface AutomatedCallUiUpdate {
  callId?: string;
  requestId: string;
  status: AutomatedCallLifecycleStatus;
  uiMessage: string;
  playbackConfirmed: boolean;
  autoDisconnected: boolean;
  canManualCallFallback: boolean;
  voiceScript?: string;
}

export interface BackendVoiceCallResponse {
  call_id: string;
  request_id: string;
  destination: string;
  provider: string;
  language: string;
  tts_locale: string;
  voice_script: string;
  status: AutomatedCallLifecycleStatus;
  playback_confirmed: boolean;
  auto_disconnected: boolean;
  village?: string | null;
  village_slug?: string | null;
  audio_url?: string | null;
  is_simulation?: boolean;
  error_message?: string | null;
  duplicate_prevented?: boolean;
}

let activeCallInFlight = false;

export function resetAutomatedVoiceCallStateForTests(): void {
  activeCallInFlight = false;
}

export function mapLifecycleStatusToUiMessage(
  status: AutomatedCallLifecycleStatus,
  playbackConfirmed: boolean,
  errorMessage?: string | null,
): string {
  switch (status) {
    case 'initiated':
    case 'ringing':
      return 'Calling hospital...';
    case 'answered':
      return 'Hospital connected.';
    case 'playing_message':
    case 'playback_completed':
      return 'Speaking emergency details...';
    case 'disconnected':
      return playbackConfirmed
        ? 'Emergency message delivered by voice.'
        : 'Call disconnected before message playback finished.';
    case 'busy':
    case 'no_answer':
    case 'rejected':
    case 'network_failure':
    case 'provider_failure':
      return errorMessage || 'Call failed / no answer.';
    case 'provider_unconfigured':
      return 'Telephony gateway not configured on backend. Use Manual Call or Open SMS.';
    case 'offline_unreachable':
      return 'Offline or backend unreachable for automated voice call. Use Manual Call or Open SMS.';
    case 'unsupported_language':
      return errorMessage || 'Requested voice language is unavailable. Use Open SMS or Manual Call.';
  }
}

export function resolveSimulationApiBaseUrl(explicitBaseUrl?: string): string {
  return (explicitBaseUrl ?? (API_CONFIG.dataBaseUrl || 'http://127.0.0.1:8001')).replace(/\/+$/, '');
}

export async function initiateAutomatedEmergencyCall(params: {
  caseInput: EmergencyVoiceScriptInput;
  destination?: string;
  requestId?: string;
  userInitiated: boolean;
  simulationMode?: boolean;
  onStatusUpdate?: (update: AutomatedCallUiUpdate) => void;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): Promise<AutomatedCallUiUpdate> {
  const requestId = params.requestId || `ecall-req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (!params.userInitiated) {
    const blocked: AutomatedCallUiUpdate = {
      requestId,
      status: 'rejected',
      uiMessage: 'Automated call requires explicit user tap.',
      playbackConfirmed: false,
      autoDisconnected: false,
      canManualCallFallback: true,
    };
    params.onStatusUpdate?.(blocked);
    return blocked;
  }

  if (activeCallInFlight) {
    const dup: AutomatedCallUiUpdate = {
      requestId,
      status: 'initiated',
      uiMessage: 'Calling hospital...',
      playbackConfirmed: false,
      autoDisconnected: false,
      canManualCallFallback: false,
    };
    params.onStatusUpdate?.(dup);
    return dup;
  }

  const scriptCheck = buildEmergencyVoiceScript(params.caseInput);
  if (!scriptCheck.supported) {
    const unsupported: AutomatedCallUiUpdate = {
      requestId,
      status: 'unsupported_language',
      uiMessage: mapLifecycleStatusToUiMessage('unsupported_language', false, scriptCheck.unsupportedReason),
      playbackConfirmed: false,
      autoDisconnected: false,
      canManualCallFallback: true,
    };
    params.onStatusUpdate?.(unsupported);
    return unsupported;
  }

  const cleanDest = normalizeDialablePhone(params.destination || getConfiguredHospitalPhone());
  if (!cleanDest) {
    const missingPhone: AutomatedCallUiUpdate = {
      requestId,
      status: 'rejected',
      uiMessage: HOSPITAL_PHONE_MISSING_LABEL,
      playbackConfirmed: false,
      autoDisconnected: false,
      canManualCallFallback: false,
      voiceScript: scriptCheck.script,
    };
    params.onStatusUpdate?.(missingPhone);
    return missingPhone;
  }
  const fetchFn = params.fetchImpl || fetch;
  const baseUrl = resolveSimulationApiBaseUrl(params.baseUrl);

  activeCallInFlight = true;
  params.onStatusUpdate?.({
    requestId,
    status: 'initiated',
    uiMessage: 'Calling hospital...',
    playbackConfirmed: false,
    autoDisconnected: false,
    canManualCallFallback: false,
    voiceScript: scriptCheck.script,
  });

  try {
    const resp = await fetchFn(`${baseUrl}/v1/emergency-call/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        request_id: requestId,
        user_initiated: true,
        destination: cleanDest,
        patient_name: params.caseInput.patientName || null,
        member_id: params.caseInput.memberId || null,
        age_label: params.caseInput.ageLabel || null,
        village: params.caseInput.village || null,
        danger_sign: params.caseInput.dangerSign || null,
        section_ids: params.caseInput.sectionIds || [],
        verified_details: params.caseInput.verifiedDetails || null,
        asha_name: params.caseInput.ashaName || null,
        asha_id: params.caseInput.ashaId || null,
        asha_contact: params.caseInput.ashaContact || null,
        language: scriptCheck.language,
        simulation_mode: Boolean(params.simulationMode),
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      const failed: AutomatedCallUiUpdate = {
        requestId,
        status: 'provider_failure',
        uiMessage: errText || 'Call failed / no answer.',
        playbackConfirmed: false,
        autoDisconnected: false,
        canManualCallFallback: true,
        voiceScript: scriptCheck.script,
      };
      params.onStatusUpdate?.(failed);
      return failed;
    }

    let data = (await resp.json()) as BackendVoiceCallResponse;
    let currentUpdate: AutomatedCallUiUpdate = {
      callId: data.call_id,
      requestId: data.request_id,
      status: data.status,
      uiMessage: mapLifecycleStatusToUiMessage(data.status, data.playback_confirmed, data.error_message),
      playbackConfirmed: Boolean(data.playback_confirmed),
      autoDisconnected: Boolean(data.auto_disconnected),
      canManualCallFallback:
        data.status === 'provider_unconfigured' ||
        data.status === 'busy' ||
        data.status === 'no_answer' ||
        data.status === 'rejected' ||
        data.status === 'network_failure' ||
        data.status === 'provider_failure',
      voiceScript: data.voice_script || scriptCheck.script,
    };
    params.onStatusUpdate?.(currentUpdate);

    // Poll until terminal state if provider is asynchronous (e.g., Twilio live call)
    const activeStatuses = new Set<AutomatedCallLifecycleStatus>([
      'initiated',
      'ringing',
      'answered',
      'playing_message',
      'playback_completed',
    ]);
    let polls = 0;
    while (activeStatuses.has(data.status) && polls < 40) {
      polls += 1;
      await new Promise((r) => setTimeout(r, 800));
      const pollResp = await fetchFn(`${baseUrl}/v1/emergency-call/${data.call_id}`);
      if (!pollResp.ok) break;
      data = (await pollResp.json()) as BackendVoiceCallResponse;
      currentUpdate = {
        callId: data.call_id,
        requestId: data.request_id,
        status: data.status,
        uiMessage: mapLifecycleStatusToUiMessage(data.status, data.playback_confirmed, data.error_message),
        playbackConfirmed: Boolean(data.playback_confirmed),
        autoDisconnected: Boolean(data.auto_disconnected),
        canManualCallFallback:
          data.status === 'provider_unconfigured' ||
          data.status === 'busy' ||
          data.status === 'no_answer' ||
          data.status === 'rejected' ||
          data.status === 'network_failure' ||
          data.status === 'provider_failure',
        voiceScript: data.voice_script || scriptCheck.script,
      };
      params.onStatusUpdate?.(currentUpdate);
    }

    return currentUpdate;
  } catch {
    const offlineUpdate: AutomatedCallUiUpdate = {
      requestId,
      status: 'offline_unreachable',
      uiMessage: mapLifecycleStatusToUiMessage('offline_unreachable', false),
      playbackConfirmed: false,
      autoDisconnected: false,
      canManualCallFallback: true,
      voiceScript: scriptCheck.script,
    };
    params.onStatusUpdate?.(offlineUpdate);
    return offlineUpdate;
  } finally {
    activeCallInFlight = false;
  }
}
