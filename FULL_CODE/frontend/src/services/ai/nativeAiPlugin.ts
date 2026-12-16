/**
 * Akhil's Independent AI Module Boundary (Part E).
 * Defines the HTTP-independent Capacitor native plugin contract for on-device AI inference,
 * local RAG protocol citations, hard-coded danger-sign escalation, and refusal handling.
 *
 * IMPORTANT: No LLM or fake clinical answers are implemented here.
 * AI functionality remains PENDING until Akhil supplies his native Capacitor plugin.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  AIAskRequest,
  AIAskResponse,
  AIHealthOut,
  MemberDetailOut,
  ProtocolSectionOut,
} from '../../types/domain';

export interface NativeAIAskPayload extends AIAskRequest {
  /** Optional cleaned member context fetched locally from Vidwan's OfflineSqliteDataService */
  member_context?: MemberDetailOut;
}

export interface SwasthyaAiNativePlugin {
  getHealth(): Promise<AIHealthOut>;
  ask(request: NativeAIAskPayload): Promise<AIAskResponse>;
  getSection(options: { section_id: string }): Promise<ProtocolSectionOut>;
}

export const SwasthyaAiPlugin = registerPlugin<SwasthyaAiNativePlugin>('SwasthyaAi');

export function isNativeAiPluginAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SwasthyaAi');
  } catch {
    return false;
  }
}
