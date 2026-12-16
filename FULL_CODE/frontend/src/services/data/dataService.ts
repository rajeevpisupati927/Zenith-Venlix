import {
  AlertStatus,
  AshaListOut,
  DataHealthOut,
  DataSourceMode,
  EscalationAlertItem,
  HouseholdDetailOut,
  HouseholdListOut,
  MemberDetailOut,
  OfflinePackageStatusOut,
  VisitCompletionResult,
  VisitListFilters,
  VisitListOut,
} from '../../types/domain';
import {
  API_CONFIG,
  getInitialDataSourceMode,
  persistDataSourceMode,
} from '../api/apiConfig';
import {
  DataAdapter,
  DevMockDataAdapter,
  HttpDataAdapter,
  OfflineDataAdapter,
} from './dataAdapter';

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
    if (mode === 'live_api') {
      return new HttpDataAdapter();
    }
    return new OfflineDataAdapter();
  }

  getMode(): DataSourceMode {
    return this.mode;
  }

  isDevelopmentFixtureMode(): boolean {
    return this.mode === 'dev_mock' && API_CONFIG.isDevRuntime;
  }

  isOfflineSqliteMode(): boolean {
    return this.mode === 'offline_sqlite';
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

  async completeVisit(params: {
    memberId: string;
    dueItem: string;
    ashaId: string;
    notes?: string;
  }): Promise<VisitCompletionResult> {
    if (!this.adapter.completeVisit) {
      throw new Error('Visit completion persistence requires offline SQLite mode.');
    }
    return this.adapter.completeVisit(params);
  }

  async updateAlertStatus(params: {
    alert: EscalationAlertItem;
    ashaId: string;
    nextStatus: AlertStatus;
  }): Promise<{ alert_id: string; status: AlertStatus; updated_at: string }> {
    if (!this.adapter.updateAlertStatus) {
      throw new Error('Alert status persistence requires offline SQLite mode.');
    }
    return this.adapter.updateAlertStatus(params);
  }

  async getPackageStatus(): Promise<OfflinePackageStatusOut | null> {
    if (!this.adapter.getPackageStatus) return null;
    return this.adapter.getPackageStatus();
  }

  async getMemberContextForAI(memberId: string): Promise<MemberDetailOut> {
    if (this.adapter.getMemberContextForAI) {
      return this.adapter.getMemberContextForAI(memberId);
    }
    return this.adapter.getMember(memberId);
  }
}

export const dataService = new DataService();
