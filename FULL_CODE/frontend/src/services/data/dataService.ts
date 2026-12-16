import {
  AlertStatus,
  AshaListOut,
  DataHealthOut,
  DataSourceMode,
  EscalationAlertItem,
  FollowupNoteOut,
  HouseholdDetailOut,
  HouseholdListOut,
  MemberDetailOut,
  OfflinePackageStatusOut,
  SyncQueueItemOut,
  SyncStatusSummary,
  VisitCompletionResult,
  VisitListFilters,
  VisitListOut,
} from '../../types/domain';
import { offlineDataService } from '../../storage/offlineDataService';
import type { SyncCycleOutcome } from '../../storage/syncEngine';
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

  subscribeLocalMutations(listener: () => void): () => void {
    return offlineDataService.subscribeMutations(listener);
  }

  async addFollowupNote(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    noteText: string;
    noteLanguage?: string;
  }): Promise<FollowupNoteOut> {
    if (!this.adapter.addFollowupNote) {
      throw new Error('Follow-up notes persistence requires offline SQLite mode.');
    }
    return this.adapter.addFollowupNote(params);
  }

  async getFollowupNotes(params: {
    householdId: string;
    memberId?: string;
  }): Promise<FollowupNoteOut[]> {
    if (!this.adapter.getFollowupNotes) return [];
    return this.adapter.getFollowupNotes(params);
  }

  async getSyncSummary(ashaId?: string): Promise<SyncStatusSummary | null> {
    if (!this.adapter.getSyncSummary) return null;
    return this.adapter.getSyncSummary(ashaId);
  }

  async listSyncOperations(ashaId?: string, limit?: number): Promise<SyncQueueItemOut[]> {
    if (!this.adapter.listSyncOperations) return [];
    return this.adapter.listSyncOperations(ashaId, limit);
  }

  async dismissSyncOperation(operationId: string): Promise<void> {
    if (!this.adapter.dismissSyncOperation) return;
    return this.adapter.dismissSyncOperation(operationId);
  }

  async syncNow(params: {
    ashaId: string;
    ashaName: string;
    baseUrl?: string;
    force?: boolean;
  }): Promise<SyncCycleOutcome | null> {
    if (!this.adapter.syncNow) return null;
    return this.adapter.syncNow(params);
  }
}

export const dataService = new DataService();
