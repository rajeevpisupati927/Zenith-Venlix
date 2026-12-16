import {
  AshaListOut,
  DataHealthOut,
  DataSourceMode,
  EscalationAlertItem,
  HouseholdDetailOut,
  HouseholdListOut,
  MemberDetailOut,
  VisitListFilters,
  VisitListOut,
} from '../../types/domain';
import {
  API_CONFIG,
  getInitialDataSourceMode,
  persistDataSourceMode,
} from '../api/apiConfig';
import { DataAdapter, DevMockDataAdapter, HttpDataAdapter } from './dataAdapter';

class DataService {
  private mode: DataSourceMode;
  private adapter: DataAdapter;
  private listeners = new Set<() => void>();

  constructor() {
    this.mode = getInitialDataSourceMode();
    this.adapter = this.buildAdapter(this.mode);
  }

  private buildAdapter(mode: DataSourceMode): DataAdapter {
    if (mode === 'dev_mock' && API_CONFIG.isDevRuntime) {
      return new DevMockDataAdapter();
    }
    return new HttpDataAdapter();
  }

  getMode(): DataSourceMode {
    return this.mode;
  }

  isDevelopmentFixtureMode(): boolean {
    return this.mode === 'dev_mock' && API_CONFIG.isDevRuntime;
  }

  setMode(mode: DataSourceMode): DataSourceMode {
    const safeMode = persistDataSourceMode(mode);
    this.mode = safeMode;
    this.adapter = this.buildAdapter(safeMode);
    this.listeners.forEach((cb) => cb());
    return safeMode;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getHealth(): Promise<DataHealthOut> {
    return this.adapter.getHealth();
  }

  getAshas(): Promise<AshaListOut> {
    return this.adapter.getAshas();
  }

  getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut> {
    return this.adapter.getVisitList(ashaId, filters);
  }

  getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut> {
    return this.adapter.getHouseholds(params);
  }

  getHousehold(householdId: string): Promise<HouseholdDetailOut> {
    return this.adapter.getHousehold(householdId);
  }

  getMember(memberId: string): Promise<MemberDetailOut> {
    return this.adapter.getMember(memberId);
  }

  getEscalationAlerts(ashaId?: string): Promise<{
    items: EscalationAlertItem[];
    isBackendSupported: boolean;
    note?: string;
  }> {
    return this.adapter.getEscalationAlerts(ashaId);
  }
}

export const dataService = new DataService();
