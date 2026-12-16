import {
  AIAskRequest,
  AIAskResponse,
  AIHealthOut,
  DataSourceMode,
  ProtocolSectionOut,
} from '../../types/domain';
import { API_CONFIG, getInitialDataSourceMode } from '../api/apiConfig';
import {
  AIAdapter,
  DevPreviewAIAdapter,
  HttpAIAdapter,
  NativePluginAIAdapter,
} from './aiAdapter';
import { dataService } from '../data/dataService';

class AIService {
  private getActiveAdapter(): AIAdapter {
    const mode: DataSourceMode = API_CONFIG.isDevRuntime
      ? dataService.getMode()
      : getInitialDataSourceMode();

    if (mode === 'dev_mock' && API_CONFIG.isDevRuntime) {
      return new DevPreviewAIAdapter();
    }
    if (mode === 'live_api') {
      return new HttpAIAdapter();
    }
    return new NativePluginAIAdapter();
  }

  isPreviewMode(): boolean {
    return this.getActiveAdapter().sourceMode === 'dev_mock';
  }

  getHealth(): Promise<AIHealthOut> {
    return this.getActiveAdapter().getHealth();
  }

  askQuestion(payload: AIAskRequest): Promise<AIAskResponse> {
    return this.getActiveAdapter().askQuestion(payload);
  }

  getSection(sectionId: string): Promise<ProtocolSectionOut> {
    return this.getActiveAdapter().getSection(sectionId);
  }
}

export const aiService = new AIService();
