import { useCallback, useEffect, useState } from 'react';
import { AIHealthOut, ChatMessageItem } from '../types/domain';
import { aiService } from '../services/ai/aiService';
import { authService } from '../services/auth/authService';
import { dataService } from '../services/data/dataService';
import { SAMPLE_EMERGENCY_SMS_RECIPIENT } from '../config/emergencyContacts';
import { offlineDataService } from '../storage/offlineDataService';
import { buildCaseEmergencySms, buildCompactReferralSms, formatVerifiedAge } from '../utils/referralSms';
import { useDataMode } from './useDataMode';

const HISTORY_STORAGE_KEY = 'swasthya_saathi_ai_chat_history_v1';

function loadStoredMessages(): ChatMessageItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessageItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useAI() {
  const { mode } = useDataMode();
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => loadStoredMessages());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<AIHealthOut | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const pollHealth = () => {
      aiService
        .getHealth()
        .then((h) => {
          if (!active) return;
          setHealth(h);
          if (h.status === 'loading') {
            timer = setTimeout(pollHealth, 2000);
          }
        })
        .catch(() => {
          if (active) {
            setHealth({
              status: 'unavailable',
              note: 'AI/ML backend service is unreachable.',
            });
          }
        });
    };

    pollHealth();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [mode]);

  const sendMessage = useCallback(async (questionText: string, memberId?: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;

    setError(null);
    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      // Auto-detect language per question directly from its script/vocabulary so
      // an English follow-up never inherits an earlier Hindi/Hinglish turn.
      const response = await aiService.askQuestion({
        question_text: trimmed,
        member_id: memberId,
      });

      const msgId = `assistant-${Date.now()}`;
      const activeUser = authService.restoreSession()?.user;
      const activeAshaId = activeUser?.ashaId;
      let metadata = response.metadata ? { ...response.metadata } : undefined;
      if (response.escalate) {
        let memberProfile = null;
        if (memberId) {
          try {
            const detail = await dataService.getMember(memberId);
            memberProfile = detail?.member ?? null;
          } catch {
            // Non-blocking: omit unavailable member fields cleanly
          }
        }

        const verifiedReadings: string[] = [];
        if (memberProfile?.last_anc_bp) verifiedReadings.push(`BP ${memberProfile.last_anc_bp}`);
        else if (memberProfile?.last_bp_reading) verifiedReadings.push(`BP ${memberProfile.last_bp_reading}`);
        if (typeof memberProfile?.last_hb_gdl === 'number') verifiedReadings.push(`Hb ${memberProfile.last_hb_gdl} g/dL`);
        if (typeof memberProfile?.last_muac_cm === 'number') verifiedReadings.push(`MUAC ${memberProfile.last_muac_cm} cm`);
        if (typeof memberProfile?.last_rbs_mg_dl === 'number') verifiedReadings.push(`RBS ${memberProfile.last_rbs_mg_dl} mg/dL`);

        const ashaPhone =
          activeUser?.identifier && /^\+?\d{7,15}$/.test(activeUser.identifier.trim())
            ? activeUser.identifier.trim()
            : null;
        const detectedLanguage =
          typeof response.metadata?.detected_language === 'string'
            ? response.metadata.detected_language
            : 'english';

        const caseSms = buildCaseEmergencySms({
          patientName: memberProfile?.name,
          memberId: memberProfile?.member_id || memberId,
          householdId: memberProfile?.household_id,
          ageDays: memberProfile?.age_days,
          village: memberProfile?.village || activeUser?.assignedVillages?.[0],
          sectionIds: response.cited_section_ids,
          measurements: verifiedReadings.length > 0 ? verifiedReadings.join(', ') : null,
          ashaContact: ashaPhone,
          ashaName: activeUser?.displayName,
          ashaId: activeAshaId,
          language: detectedLanguage,
        });

        const compactSms = buildCompactReferralSms({
          sectionIds: response.cited_section_ids,
          ashaId: activeAshaId,
          village: memberProfile?.village,
          memberId: memberProfile?.member_id || memberId,
          summaryHint: response.answer_text,
        });
        metadata = {
          ...(metadata || {}),
          referral_sms: caseSms,
          referral_sms_compact: compactSms,
          referral_sms_recipient: SAMPLE_EMERGENCY_SMS_RECIPIENT,
          referral_sms_status: mode === 'offline_sqlite' ? 'queued' : 'ready',
          emergency_case_context: {
            patientName: memberProfile?.name || null,
            memberId: memberProfile?.member_id || memberId || null,
            ageLabel: formatVerifiedAge(memberProfile?.age_days) || null,
            village: memberProfile?.village || activeUser?.assignedVillages?.[0] || null,
            sectionIds: response.cited_section_ids,
            verifiedDetails: verifiedReadings.length > 0 ? verifiedReadings.join(', ') : null,
            ashaName: activeUser?.displayName || null,
            ashaId: activeAshaId || null,
            ashaContact: ashaPhone,
            language: detectedLanguage,
          },
        };
        if (mode === 'offline_sqlite' && !aiService.isPreviewMode()) {
          void offlineDataService
            .queueReferralSms({
              sourceType: 'ai_escalation',
              sourceRefId: msgId,
              ashaId: activeAshaId || 'ASHA-LOCAL',
              householdId: memberProfile?.household_id || null,
              memberId: memberProfile?.member_id || memberId || null,
              sectionIds: response.cited_section_ids,
              smsBody: compactSms,
            })
            .catch(() => {
              // Non-blocking best-effort local outbox persistence
            });
        }
      }

      const assistantMsg: ChatMessageItem = {
        id: msgId,
        sender: 'assistant',
        text: response.answer_text,
        timestamp: new Date().toISOString(),
        cited_section_ids: response.cited_section_ids,
        escalate: response.escalate,
        refused: response.refused,
        latency_ms: response.latency_ms,
        isPreviewOnly: aiService.isPreviewMode(),
        metadata,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : mode === 'live_api'
            ? 'Failed to reach AI Health Assistant backend (/v1/ask).'
            : 'On-device AI assistant could not process this question offline.';
      setError(msg);
    } finally {
      setSending(false);
    }
  }, [messages, mode]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    setError(null);
    try {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return {
    messages,
    sending,
    error,
    health,
    isPreviewMode: aiService.isPreviewMode(),
    sendMessage,
    clearHistory,
  };
}
