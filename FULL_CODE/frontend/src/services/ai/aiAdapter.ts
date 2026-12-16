import {
  AIAskRequest,
  AIAskResponse,
  AIHealthOut,
  DataSourceMode,
  ProtocolSectionOut,
} from '../../types/domain';
import { API_CONFIG } from '../api/apiConfig';
import { ApiClientError, requestJson } from '../api/apiClient';

export interface AIAdapter {
  readonly sourceMode: DataSourceMode;
  getHealth(): Promise<AIHealthOut>;
  askQuestion(payload: AIAskRequest): Promise<AIAskResponse>;
  getSection(sectionId: string): Promise<ProtocolSectionOut>;
}

/**
 * Live HTTP adapter for Akhil's AI/ML endpoints (/v1/health, /v1/ask, /v1/sections/{id}).
 * Does not fabricate answers when unavailable.
 */
export class HttpAIAdapter implements AIAdapter {
  readonly sourceMode: DataSourceMode = 'live_api';
  private readonly explicitBaseUrl?: string;

  constructor(baseUrl?: string) {
    this.explicitBaseUrl = baseUrl ? baseUrl.replace(/\/$/, '') : undefined;
  }

  private get baseUrl(): string {
    const base = (this.explicitBaseUrl ?? API_CONFIG.aiBaseUrl).replace(/\/$/, '');
    if (!base) {
      throw new ApiClientError(
        'Local AI API URL is not configured. Configure your laptop LAN IP or emulator host in Profile & Settings.',
        { isNetworkError: true },
      );
    }
    return base;
  }

  getHealth(): Promise<AIHealthOut> {
    return requestJson<AIHealthOut>(`${this.baseUrl}/v1/health`);
  }

  askQuestion(payload: AIAskRequest): Promise<AIAskResponse> {
    return requestJson<AIAskResponse>(`${this.baseUrl}/v1/ask`, {
      method: 'POST',
      body: payload,
    });
  }

  getSection(sectionId: string): Promise<ProtocolSectionOut> {
    return requestJson<ProtocolSectionOut>(
      `${this.baseUrl}/v1/sections/${encodeURIComponent(sectionId)}`,
    );
  }
}

/**
 * Development-only UI Preview adapter.
 * NEVER fabricates real clinical AI medical advice.
 * Clearly marks all responses as UI-only integration previews while POST /v1/ask is unavailable.
 */
export class DevPreviewAIAdapter implements AIAdapter {
  readonly sourceMode: DataSourceMode = 'dev_mock';

  private ensureDev(): void {
    if (!API_CONFIG.isDevRuntime) {
      throw new ApiClientError('AI UI Preview adapter is disabled in production.', { status: 403 });
    }
  }

  async getHealth(): Promise<AIHealthOut> {
    this.ensureDev();
    return {
      status: 'preview_only',
      offline: true,
      note: 'AI/ML backend (/v1/ask) is not connected. Running UI preview mode only.',
    };
  }

  async askQuestion(payload: AIAskRequest): Promise<AIAskResponse> {
    this.ensureDev();
    await new Promise((r) => globalThis.setTimeout(r, 380));

    const q = payload.question_text.trim().toLowerCase();

    // UI preview showcase triggers ONLY for inspecting escalation/refusal/normal card layouts
    if (q.includes('[preview:escalation]') || q.includes('preview escalation')) {
      return {
        question_id: 'UI-PREVIEW-ESC',
        answer_text:
          '[UI PREVIEW ONLY — AI BACKEND NOT CONNECTED] This demonstrates how an escalation response from POST /v1/ask will render with an urgent referral banner. No automated clinical screening was performed.',
        cited_section_ids: ['ESC-1.1'],
        escalate: true,
        refused: false,
        latency_ms: 0,
        metadata: { preview: true },
      };
    }

    if (q.includes('[preview:refusal]') || q.includes('preview refusal')) {
      return {
        question_id: 'UI-PREVIEW-REF',
        answer_text:
          '[UI PREVIEW ONLY — AI BACKEND NOT CONNECTED] This demonstrates how an out-of-scope refusal card from POST /v1/ask will render with a redirect to an ANM / Medical Officer.',
        cited_section_ids: ['SCP-1.1'],
        escalate: false,
        refused: true,
        redirect_target: 'PHC Medical Officer / Supervising ANM',
        latency_ms: 0,
        metadata: { preview: true },
      };
    }

    return {
      question_id: 'UI-PREVIEW-MSG',
      answer_text:
        '[UI PREVIEW ONLY — AI BACKEND NOT CONNECTED] Your question was received by the frontend chat interface. Live protocol retrieval and clinical answers require Akhil’s POST /v1/ask service, which is not yet available in this repository.',
      cited_section_ids: [],
      escalate: false,
      refused: false,
      latency_ms: 0,
      metadata: { preview: true, pending_endpoint: 'POST /v1/ask' },
    };
  }

  async getSection(sectionId: string): Promise<ProtocolSectionOut> {
    this.ensureDev();
    return {
      section_id: sectionId,
      title: 'Protocol Section Preview (Backend Pending)',
      content:
        'Live protocol text lookup requires Akhil’s GET /v1/sections/{id} endpoint and local data/protocols/*.md files.',
    };
  }
}
