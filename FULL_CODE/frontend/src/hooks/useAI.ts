import { useCallback, useEffect, useState } from 'react';
import { AIHealthOut, ChatMessageItem } from '../types/domain';
import { aiService } from '../services/ai/aiService';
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
      const response = await aiService.askQuestion({
        question_text: trimmed,
        member_id: memberId,
      });

      const assistantMsg: ChatMessageItem = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: response.answer_text,
        timestamp: new Date().toISOString(),
        cited_section_ids: response.cited_section_ids,
        escalate: response.escalate,
        refused: response.refused,
        latency_ms: response.latency_ms,
        isPreviewOnly: aiService.isPreviewMode(),
        metadata: response.metadata,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to reach AI Health Assistant backend (/v1/ask).';
      setError(msg);
    } finally {
      setSending(false);
    }
  }, []);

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
