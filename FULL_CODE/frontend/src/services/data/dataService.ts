import {
  AlertStatus,
  AshaListOut,
  DataHealthOut,
  DataSourceMode,
  DocumentAuditLogOut,
  EscalationAlertItem,
  FollowupNoteOut,
  FollowupTaskOut,
  FollowupTaskStatus,
  GeoGroupOut,
  HouseholdDetailOut,
  HouseholdListOut,
  HouseholdLocationAuditOut,
  HouseholdLocationOut,
  LocationCaptureSource,
  MemberDetailOut,
  OcrCandidateField,
  OcrLanguageMode,
  OfflinePackageStatusOut,
  RouteAuditLogOut,
  RoutePlanOut,
  RouteStopVisitStatus,
  ScannedDocumentOut,
  SyncQueueItemOut,
  SyncStatusSummary,
  TimelineEntryOut,
  VerifiedObservationOut,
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

  async createFollowupTask(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    sourceRecordId?: string | null;
    title?: string;
    dueDate: string;
    reason: string;
  }): Promise<FollowupTaskOut> {
    if (!this.adapter.createFollowupTask) {
      throw new Error('Follow-up tasks require offline SQLite mode.');
    }
    return this.adapter.createFollowupTask(params);
  }

  async getFollowupTasks(params: {
    ashaId: string;
    householdId?: string;
    status?: FollowupTaskStatus;
  }): Promise<FollowupTaskOut[]> {
    if (!this.adapter.getFollowupTasks) return [];
    return this.adapter.getFollowupTasks(params);
  }

  async detectAndFlagOverdueTasks(ashaId: string): Promise<FollowupTaskOut[]> {
    if (!this.adapter.detectAndFlagOverdueTasks) return [];
    return this.adapter.detectAndFlagOverdueTasks(ashaId);
  }

  async rescheduleFollowupTask(params: {
    taskId: string;
    ashaId: string;
    rescheduledDate: string;
    reason?: string;
  }): Promise<FollowupTaskOut> {
    if (!this.adapter.rescheduleFollowupTask) {
      throw new Error('Follow-up task rescheduling requires offline SQLite mode.');
    }
    return this.adapter.rescheduleFollowupTask(params);
  }

  async completeFollowupTask(params: {
    taskId: string;
    ashaId: string;
    notes?: string;
  }): Promise<FollowupTaskOut> {
    if (!this.adapter.completeFollowupTask) {
      throw new Error('Follow-up task completion requires offline SQLite mode.');
    }
    return this.adapter.completeFollowupTask(params);
  }

  async getHouseholdTimeline(householdId: string): Promise<TimelineEntryOut[]> {
    if (!this.adapter.getHouseholdTimeline) return [];
    return this.adapter.getHouseholdTimeline(householdId);
  }

  async getMemberTimeline(memberId: string): Promise<TimelineEntryOut[]> {
    if (!this.adapter.getMemberTimeline) return [];
    return this.adapter.getMemberTimeline(memberId);
  }

  async createScannedDocumentRecord(params: {
    documentId: string;
    householdId: string;
    memberId?: string | null;
    ashaId: string;
    imageRelPath: string;
    imageSha256: string;
    imageWidth: number;
    imageHeight: number;
    qualityWarnings: string[];
    languageMode: OcrLanguageMode;
  }): Promise<ScannedDocumentOut> {
    if (!this.adapter.createScannedDocumentRecord) {
      throw new Error('Document scanning requires offline SQLite mode.');
    }
    return this.adapter.createScannedDocumentRecord(params);
  }

  async saveDocumentOcrResult(params: {
    documentId: string;
    ashaId: string;
    languageMode: OcrLanguageMode;
    detectedScript: string | null;
    ocrEngine: string | null;
    processingStatus: 'ocr_completed' | 'ocr_failed';
    rawOcrText: string | null;
    ocrConfidenceMean: number | null;
    ocrLatencyMs: number | null;
    candidateFields: OcrCandidateField[];
    errorMessage?: string | null;
  }): Promise<ScannedDocumentOut> {
    if (!this.adapter.saveDocumentOcrResult) {
      throw new Error('Document scanning requires offline SQLite mode.');
    }
    return this.adapter.saveDocumentOcrResult(params);
  }

  async submitDocumentVerificationDecisions(params: {
    documentId: string;
    ashaId: string;
    decisions: Array<{
      field_id: string;
      decision: 'CONFIRMED' | 'CORRECTED' | 'REJECTED';
      verified_value: string;
      notes?: string | null;
    }>;
  }): Promise<{
    document: ScannedDocumentOut;
    savedObservations: VerifiedObservationOut[];
  }> {
    if (!this.adapter.submitDocumentVerificationDecisions) {
      throw new Error('Document verification requires offline SQLite mode.');
    }
    return this.adapter.submitDocumentVerificationDecisions(params);
  }

  async deleteScannedDocumentRecord(params: {
    documentId: string;
    ashaId: string;
    reason?: string;
  }): Promise<{ deleted: boolean; imageRelPath: string }> {
    if (!this.adapter.deleteScannedDocumentRecord) {
      throw new Error('Document deletion requires offline SQLite mode.');
    }
    return this.adapter.deleteScannedDocumentRecord(params);
  }

  async getScannedDocuments(params: {
    householdId: string;
    memberId?: string;
    includeDeleted?: boolean;
  }): Promise<ScannedDocumentOut[]> {
    if (!this.adapter.getScannedDocuments) return [];
    return this.adapter.getScannedDocuments(params);
  }

  async getVerifiedObservations(params: {
    householdId: string;
    memberId?: string;
  }): Promise<VerifiedObservationOut[]> {
    if (!this.adapter.getVerifiedObservations) return [];
    return this.adapter.getVerifiedObservations(params);
  }

  async getDocumentAuditLog(params: { documentId: string }): Promise<DocumentAuditLogOut[]> {
    if (!this.adapter.getDocumentAuditLog) return [];
    return this.adapter.getDocumentAuditLog(params);
  }

  async getHouseholdLocations(params?: {
    ashaId?: string;
    village?: string;
  }): Promise<HouseholdLocationOut[]> {
    if (!this.adapter.getHouseholdLocations) return [];
    return this.adapter.getHouseholdLocations(params);
  }

  async getHouseholdLocation(householdId: string): Promise<HouseholdLocationOut> {
    if (!this.adapter.getHouseholdLocation) {
      throw new Error('Household location tracking requires offline SQLite mode.');
    }
    return this.adapter.getHouseholdLocation(householdId);
  }

  async getHouseholdLocationAudit(householdId: string): Promise<HouseholdLocationAuditOut[]> {
    if (!this.adapter.getHouseholdLocationAudit) return [];
    return this.adapter.getHouseholdLocationAudit(householdId);
  }

  async upsertHouseholdLocation(params: {
    householdId: string;
    ashaId: string;
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    captureSource: LocationCaptureSource;
    deviceRef?: string | null;
    correctionReason?: string | null;
    verifyImmediately?: boolean;
  }): Promise<HouseholdLocationOut> {
    if (!this.adapter.upsertHouseholdLocation) {
      throw new Error('Household GPS persistence requires offline SQLite mode.');
    }
    return this.adapter.upsertHouseholdLocation(params);
  }

  async verifyHouseholdLocation(params: {
    householdId: string;
    ashaId: string;
    decision: 'VERIFIED' | 'REJECTED';
    reason?: string | null;
  }): Promise<HouseholdLocationOut> {
    if (!this.adapter.verifyHouseholdLocation) {
      throw new Error('Location verification requires offline SQLite mode.');
    }
    return this.adapter.verifyHouseholdLocation(params);
  }

  async generateAndSaveGeoGroups(params: {
    ashaId: string;
    radiusKm: number;
  }): Promise<{ groups: GeoGroupOut[]; excludedHouseholdIds: string[] }> {
    if (!this.adapter.generateAndSaveGeoGroups) {
      throw new Error('Geographic grouping requires offline SQLite mode.');
    }
    return this.adapter.generateAndSaveGeoGroups(params);
  }

  async moveHouseholdToGeoGroup(params: {
    ashaId: string;
    targetGroupId: string;
    householdId: string;
  }): Promise<GeoGroupOut[]> {
    if (!this.adapter.moveHouseholdToGeoGroup) {
      throw new Error('Group adjustment requires offline SQLite mode.');
    }
    return this.adapter.moveHouseholdToGeoGroup(params);
  }

  async getGeoGroups(ashaId: string): Promise<GeoGroupOut[]> {
    if (!this.adapter.getGeoGroups) return [];
    return this.adapter.getGeoGroups(ashaId);
  }

  async createPrioritySafeRoutePlan(params: {
    ashaId: string;
    name?: string;
    householdIds?: string[];
    startLat?: number | null;
    startLng?: number | null;
  }): Promise<RoutePlanOut> {
    if (!this.adapter.createPrioritySafeRoutePlan) {
      throw new Error('Route planning requires offline SQLite mode.');
    }
    return this.adapter.createPrioritySafeRoutePlan(params);
  }

  async reorderRouteStops(params: {
    routeId: string;
    ashaId: string;
    orderedStopIds: string[];
  }): Promise<RoutePlanOut> {
    if (!this.adapter.reorderRouteStops) {
      throw new Error('Route reordering requires offline SQLite mode.');
    }
    return this.adapter.reorderRouteStops(params);
  }

  async updateRouteStopStatus(params: {
    routeId: string;
    stopId: string;
    ashaId: string;
    visitStatus: RouteStopVisitStatus;
    notes?: string;
  }): Promise<RoutePlanOut> {
    if (!this.adapter.updateRouteStopStatus) {
      throw new Error('Route visit updates require offline SQLite mode.');
    }
    return this.adapter.updateRouteStopStatus(params);
  }

  async getRoutePlans(ashaId: string): Promise<RoutePlanOut[]> {
    if (!this.adapter.getRoutePlans) return [];
    return this.adapter.getRoutePlans(ashaId);
  }

  async getRouteAuditLog(routeId: string): Promise<RouteAuditLogOut[]> {
    if (!this.adapter.getRouteAuditLog) return [];
    return this.adapter.getRouteAuditLog(routeId);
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
