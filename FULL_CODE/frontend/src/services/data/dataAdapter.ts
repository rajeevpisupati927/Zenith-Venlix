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
import {
  DEV_ASHAS,
  DEV_HEALTH,
  DEV_REFERENCE_DATE,
} from '../../mocks/development/ashaData';
import { DEV_VISIT_ITEMS } from '../../mocks/development/visitData';
import {
  DEV_HOUSEHOLDS,
  getDevHouseholdDetail,
  getDevMemberDetail,
} from '../../mocks/development/householdData';
import { DEV_ESCALATION_ALERTS } from '../../mocks/development/alertsAndRefusalData';
import { API_CONFIG } from '../api/apiConfig';
import { ApiClientError, requestJson } from '../api/apiClient';
import { offlineDataService } from '../../storage/offlineDataService';
import { offlineSyncEngine, SyncCycleOutcome } from '../../storage/syncEngine';

export interface DataAdapter {
  readonly sourceMode: DataSourceMode;
  getHealth(): Promise<DataHealthOut>;
  getAshas(): Promise<AshaListOut>;
  getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut>;
  getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut>;
  getHousehold(householdId: string): Promise<HouseholdDetailOut>;
  getMember(memberId: string): Promise<MemberDetailOut>;
  getEscalationAlerts(ashaId?: string): Promise<{
    items: EscalationAlertItem[];
    isBackendSupported: boolean;
    note?: string;
  }>;
  completeVisit?(params: {
    memberId: string;
    dueItem: string;
    ashaId: string;
    notes?: string;
  }): Promise<VisitCompletionResult>;
  updateAlertStatus?(params: {
    alert: EscalationAlertItem;
    ashaId: string;
    nextStatus: AlertStatus;
  }): Promise<{ alert_id: string; status: AlertStatus; updated_at: string }>;
  addFollowupNote?(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    noteText: string;
    noteLanguage?: string;
  }): Promise<FollowupNoteOut>;
  getFollowupNotes?(params: {
    householdId: string;
    memberId?: string;
  }): Promise<FollowupNoteOut[]>;
  createFollowupTask?(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    sourceRecordId?: string | null;
    title?: string;
    dueDate: string;
    reason: string;
  }): Promise<FollowupTaskOut>;
  getFollowupTasks?(params: {
    ashaId: string;
    householdId?: string;
    status?: FollowupTaskStatus;
  }): Promise<FollowupTaskOut[]>;
  detectAndFlagOverdueTasks?(ashaId: string): Promise<FollowupTaskOut[]>;
  rescheduleFollowupTask?(params: {
    taskId: string;
    ashaId: string;
    rescheduledDate: string;
    reason?: string;
  }): Promise<FollowupTaskOut>;
  completeFollowupTask?(params: {
    taskId: string;
    ashaId: string;
    notes?: string;
  }): Promise<FollowupTaskOut>;
  getHouseholdTimeline?(householdId: string): Promise<TimelineEntryOut[]>;
  getMemberTimeline?(memberId: string): Promise<TimelineEntryOut[]>;
  createScannedDocumentRecord?(params: {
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
  }): Promise<ScannedDocumentOut>;
  saveDocumentOcrResult?(params: {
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
  }): Promise<ScannedDocumentOut>;
  submitDocumentVerificationDecisions?(params: {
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
  }>;
  deleteScannedDocumentRecord?(params: {
    documentId: string;
    ashaId: string;
    reason?: string;
  }): Promise<{ deleted: boolean; imageRelPath: string }>;
  getScannedDocuments?(params: {
    householdId: string;
    memberId?: string;
    includeDeleted?: boolean;
  }): Promise<ScannedDocumentOut[]>;
  getVerifiedObservations?(params: {
    householdId: string;
    memberId?: string;
  }): Promise<VerifiedObservationOut[]>;
  getDocumentAuditLog?(params: { documentId: string }): Promise<DocumentAuditLogOut[]>;
  getHouseholdLocations?(params?: {
    ashaId?: string;
    village?: string;
  }): Promise<HouseholdLocationOut[]>;
  getHouseholdLocation?(householdId: string): Promise<HouseholdLocationOut>;
  getHouseholdLocationAudit?(householdId: string): Promise<HouseholdLocationAuditOut[]>;
  upsertHouseholdLocation?(params: {
    householdId: string;
    ashaId: string;
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    captureSource: LocationCaptureSource;
    deviceRef?: string | null;
    correctionReason?: string | null;
    verifyImmediately?: boolean;
  }): Promise<HouseholdLocationOut>;
  verifyHouseholdLocation?(params: {
    householdId: string;
    ashaId: string;
    decision: 'VERIFIED' | 'REJECTED';
    reason?: string | null;
  }): Promise<HouseholdLocationOut>;
  generateAndSaveGeoGroups?(params: {
    ashaId: string;
    radiusKm: number;
  }): Promise<{ groups: GeoGroupOut[]; excludedHouseholdIds: string[] }>;
  moveHouseholdToGeoGroup?(params: {
    ashaId: string;
    targetGroupId: string;
    householdId: string;
  }): Promise<GeoGroupOut[]>;
  getGeoGroups?(ashaId: string): Promise<GeoGroupOut[]>;
  createPrioritySafeRoutePlan?(params: {
    ashaId: string;
    name?: string;
    householdIds?: string[];
    startLat?: number | null;
    startLng?: number | null;
  }): Promise<RoutePlanOut>;
  reorderRouteStops?(params: {
    routeId: string;
    ashaId: string;
    orderedStopIds: string[];
  }): Promise<RoutePlanOut>;
  updateRouteStopStatus?(params: {
    routeId: string;
    stopId: string;
    ashaId: string;
    visitStatus: RouteStopVisitStatus;
    notes?: string;
  }): Promise<RoutePlanOut>;
  getRoutePlans?(ashaId: string): Promise<RoutePlanOut[]>;
  getRouteAuditLog?(routeId: string): Promise<RouteAuditLogOut[]>;
  getSyncSummary?(ashaId?: string): Promise<SyncStatusSummary>;
  listSyncOperations?(ashaId?: string, limit?: number): Promise<SyncQueueItemOut[]>;
  dismissSyncOperation?(operationId: string): Promise<void>;
  syncNow?(params: {
    ashaId: string;
    ashaName: string;
    baseUrl?: string;
    force?: boolean;
  }): Promise<SyncCycleOutcome>;
  getPackageStatus?(): Promise<OfflinePackageStatusOut>;
  getMemberContextForAI?(memberId: string): Promise<MemberDetailOut>;
}

/**
 * Phone-only offline SQLite adapter backed by Capacitor SQLite + TypeScript VIS engine.
 */
export class OfflineDataAdapter implements DataAdapter {
  readonly sourceMode: DataSourceMode = 'offline_sqlite';

  getHealth(): Promise<DataHealthOut> {
    return offlineDataService.getHealth();
  }

  getAshas(): Promise<AshaListOut> {
    return offlineDataService.getAshas();
  }

  getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut> {
    return offlineDataService.getVisitList(ashaId, filters);
  }

  getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut> {
    return offlineDataService.getHouseholds(params);
  }

  getHousehold(householdId: string): Promise<HouseholdDetailOut> {
    return offlineDataService.getHousehold(householdId);
  }

  getMember(memberId: string): Promise<MemberDetailOut> {
    return offlineDataService.getMember(memberId);
  }

  getEscalationAlerts(ashaId?: string) {
    return offlineDataService.getEscalationAlerts(ashaId);
  }

  completeVisit(params: {
    memberId: string;
    dueItem: string;
    ashaId: string;
    notes?: string;
  }): Promise<VisitCompletionResult> {
    return offlineDataService.completeVisit(params);
  }

  updateAlertStatus(params: {
    alert: EscalationAlertItem;
    ashaId: string;
    nextStatus: AlertStatus;
  }): Promise<{ alert_id: string; status: AlertStatus; updated_at: string }> {
    return offlineDataService.updateAlertStatus(params);
  }

  getPackageStatus(): Promise<OfflinePackageStatusOut> {
    return offlineDataService.getPackageStatus();
  }

  getMemberContextForAI(memberId: string): Promise<MemberDetailOut> {
    return offlineDataService.getMemberContextForAI(memberId);
  }

  addFollowupNote(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    noteText: string;
    noteLanguage?: string;
  }): Promise<FollowupNoteOut> {
    return offlineDataService.addFollowupNote(params);
  }

  getFollowupNotes(params: {
    householdId: string;
    memberId?: string;
  }): Promise<FollowupNoteOut[]> {
    return offlineDataService.getFollowupNotes(params);
  }

  createFollowupTask(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    sourceRecordId?: string | null;
    title?: string;
    dueDate: string;
    reason: string;
  }): Promise<FollowupTaskOut> {
    return offlineDataService.createFollowupTask(params);
  }

  getFollowupTasks(params: {
    ashaId: string;
    householdId?: string;
    status?: FollowupTaskStatus;
  }): Promise<FollowupTaskOut[]> {
    return offlineDataService.getFollowupTasks(params);
  }

  detectAndFlagOverdueTasks(ashaId: string): Promise<FollowupTaskOut[]> {
    return offlineDataService.detectAndFlagOverdueTasks(ashaId);
  }

  rescheduleFollowupTask(params: {
    taskId: string;
    ashaId: string;
    rescheduledDate: string;
    reason?: string;
  }): Promise<FollowupTaskOut> {
    return offlineDataService.rescheduleFollowupTask(params);
  }

  completeFollowupTask(params: {
    taskId: string;
    ashaId: string;
    notes?: string;
  }): Promise<FollowupTaskOut> {
    return offlineDataService.completeFollowupTask(params);
  }

  getHouseholdTimeline(householdId: string): Promise<TimelineEntryOut[]> {
    return offlineDataService.getHouseholdTimeline(householdId);
  }

  getMemberTimeline(memberId: string): Promise<TimelineEntryOut[]> {
    return offlineDataService.getMemberTimeline(memberId);
  }

  createScannedDocumentRecord(params: {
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
    return offlineDataService.createScannedDocumentRecord(params);
  }

  saveDocumentOcrResult(params: {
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
    return offlineDataService.saveDocumentOcrResult(params);
  }

  submitDocumentVerificationDecisions(params: {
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
    return offlineDataService.submitDocumentVerificationDecisions(params);
  }

  deleteScannedDocumentRecord(params: {
    documentId: string;
    ashaId: string;
    reason?: string;
  }): Promise<{ deleted: boolean; imageRelPath: string }> {
    return offlineDataService.deleteScannedDocumentRecord(params);
  }

  getScannedDocuments(params: {
    householdId: string;
    memberId?: string;
    includeDeleted?: boolean;
  }): Promise<ScannedDocumentOut[]> {
    return offlineDataService.getScannedDocuments(params);
  }

  getVerifiedObservations(params: {
    householdId: string;
    memberId?: string;
  }): Promise<VerifiedObservationOut[]> {
    return offlineDataService.getVerifiedObservations(params);
  }

  getDocumentAuditLog(params: { documentId: string }): Promise<DocumentAuditLogOut[]> {
    return offlineDataService.getDocumentAuditLog(params);
  }

  getHouseholdLocations(params?: {
    ashaId?: string;
    village?: string;
  }): Promise<HouseholdLocationOut[]> {
    return offlineDataService.getHouseholdLocations(params);
  }

  getHouseholdLocation(householdId: string): Promise<HouseholdLocationOut> {
    return offlineDataService.getHouseholdLocation(householdId);
  }

  getHouseholdLocationAudit(householdId: string): Promise<HouseholdLocationAuditOut[]> {
    return offlineDataService.getHouseholdLocationAudit(householdId);
  }

  upsertHouseholdLocation(params: {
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
    return offlineDataService.upsertHouseholdLocation(params);
  }

  verifyHouseholdLocation(params: {
    householdId: string;
    ashaId: string;
    decision: 'VERIFIED' | 'REJECTED';
    reason?: string | null;
  }): Promise<HouseholdLocationOut> {
    return offlineDataService.verifyHouseholdLocation(params);
  }

  generateAndSaveGeoGroups(params: {
    ashaId: string;
    radiusKm: number;
  }): Promise<{ groups: GeoGroupOut[]; excludedHouseholdIds: string[] }> {
    return offlineDataService.generateAndSaveGeoGroups(params);
  }

  moveHouseholdToGeoGroup(params: {
    ashaId: string;
    targetGroupId: string;
    householdId: string;
  }): Promise<GeoGroupOut[]> {
    return offlineDataService.moveHouseholdToGeoGroup(params);
  }

  getGeoGroups(ashaId: string): Promise<GeoGroupOut[]> {
    return offlineDataService.getGeoGroups(ashaId);
  }

  createPrioritySafeRoutePlan(params: {
    ashaId: string;
    name?: string;
    householdIds?: string[];
    startLat?: number | null;
    startLng?: number | null;
  }): Promise<RoutePlanOut> {
    return offlineDataService.createPrioritySafeRoutePlan(params);
  }

  reorderRouteStops(params: {
    routeId: string;
    ashaId: string;
    orderedStopIds: string[];
  }): Promise<RoutePlanOut> {
    return offlineDataService.reorderRouteStops(params);
  }

  updateRouteStopStatus(params: {
    routeId: string;
    stopId: string;
    ashaId: string;
    visitStatus: RouteStopVisitStatus;
    notes?: string;
  }): Promise<RoutePlanOut> {
    return offlineDataService.updateRouteStopStatus(params);
  }

  getRoutePlans(ashaId: string): Promise<RoutePlanOut[]> {
    return offlineDataService.getRoutePlans(ashaId);
  }

  getRouteAuditLog(routeId: string): Promise<RouteAuditLogOut[]> {
    return offlineDataService.getRouteAuditLog(routeId);
  }

  getSyncSummary(ashaId?: string): Promise<SyncStatusSummary> {
    return offlineSyncEngine.getStatusSummary(ashaId);
  }

  listSyncOperations(ashaId?: string, limit?: number): Promise<SyncQueueItemOut[]> {
    return offlineSyncEngine.listOperations(ashaId, undefined, limit);
  }

  dismissSyncOperation(operationId: string): Promise<void> {
    return offlineSyncEngine.dismissConflictOrFailed(operationId);
  }

  syncNow(params: {
    ashaId: string;
    ashaName: string;
    baseUrl?: string;
    force?: boolean;
  }): Promise<SyncCycleOutcome> {
    return offlineSyncEngine.syncNow(params);
  }
}

/**
 * Live HTTP adapter targeting Vidwan's FastAPI router (/v1/data/*).
 * Never silently falls back to mock data on failure.
 */
export class HttpDataAdapter implements DataAdapter {
  readonly sourceMode: DataSourceMode = 'live_api';
  private readonly explicitBaseUrl?: string;

  constructor(baseUrl?: string) {
    this.explicitBaseUrl = baseUrl ? baseUrl.replace(/\/$/, '') : undefined;
  }

  private get baseUrl(): string {
    const base = (this.explicitBaseUrl ?? API_CONFIG.dataBaseUrl).replace(/\/$/, '');
    if (!base) {
      throw new ApiClientError(
        'Local Data API URL is not configured. Configure your laptop LAN IP or emulator host in Profile & Settings.',
        { isNetworkError: true },
      );
    }
    return base;
  }

  getHealth(): Promise<DataHealthOut> {
    return requestJson<DataHealthOut>(`${this.baseUrl}/v1/data/health`);
  }

  getAshas(): Promise<AshaListOut> {
    return requestJson<AshaListOut>(`${this.baseUrl}/v1/data/ashas`);
  }

  getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut> {
    const query = new URLSearchParams({ asha_id: ashaId });
    if (filters?.priority !== undefined) {
      query.set('priority', String(filters.priority));
    }
    if (filters?.status) {
      query.set('status', filters.status);
    }
    if (filters?.village) {
      query.set('village', filters.village);
    }
    return requestJson<VisitListOut>(`${this.baseUrl}/v1/data/visit-list?${query.toString()}`);
  }

  getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut> {
    const query = new URLSearchParams();
    if (params?.ashaId) query.set('asha_id', params.ashaId);
    if (params?.village) query.set('village', params.village);
    const qs = query.toString();
    return requestJson<HouseholdListOut>(
      `${this.baseUrl}/v1/data/households${qs ? `?${qs}` : ''}`,
    );
  }

  getHousehold(householdId: string): Promise<HouseholdDetailOut> {
    return requestJson<HouseholdDetailOut>(
      `${this.baseUrl}/v1/data/households/${encodeURIComponent(householdId)}`,
    );
  }

  getMember(memberId: string): Promise<MemberDetailOut> {
    return requestJson<MemberDetailOut>(
      `${this.baseUrl}/v1/data/members/${encodeURIComponent(memberId)}`,
    );
  }

  async getEscalationAlerts(): Promise<{
    items: EscalationAlertItem[];
    isBackendSupported: boolean;
    note?: string;
  }> {
    // No dedicated /v1/data/alerts or escalation persistence endpoint exists in the backend yet.
    return {
      items: [],
      isBackendSupported: false,
      note: 'Dedicated backend escalation alerts endpoint is not yet implemented. Danger-sign escalations come from the AI service (/v1/ask) once connected.',
    };
  }
}

/**
 * Development-only mock adapter using clearly marked fixtures.
 * Only used in DEV mode when backend API is unavailable or dev_mock is chosen.
 */
export class DevMockDataAdapter implements DataAdapter {
  readonly sourceMode: DataSourceMode = 'dev_mock';

  private ensureDev(): void {
    if (!API_CONFIG.isDevRuntime) {
      throw new ApiClientError('Development mock data adapter is disabled in production.', {
        status: 403,
      });
    }
  }

  async getHealth(): Promise<DataHealthOut> {
    this.ensureDev();
    return DEV_HEALTH;
  }

  async getAshas(): Promise<AshaListOut> {
    this.ensureDev();
    return {
      reference_date: DEV_REFERENCE_DATE,
      total: DEV_ASHAS.length,
      ashas: DEV_ASHAS,
    };
  }

  async getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut> {
    this.ensureDev();
    await new Promise((r) => globalThis.setTimeout(r, 140));

    const asha = DEV_ASHAS.find((a) => a.asha_id === ashaId);
    if (!asha) {
      throw new ApiClientError(`Unknown asha_id: '${ashaId}'`, { status: 404 });
    }

    const filtered = DEV_VISIT_ITEMS.filter((item) => {
      if (item.asha_id !== ashaId) return false;
      if (filters?.priority !== undefined && item.priority !== filters.priority) return false;
      if (filters?.status && item.status !== filters.status) return false;
      if (filters?.village && item.village !== filters.village) return false;
      return true;
    }).sort((a, b) => a.priority - b.priority || a.village.localeCompare(b.village));

    const uniqueMembers = new Set(filtered.map((i) => i.member_id)).size;

    return {
      reference_date: DEV_REFERENCE_DATE,
      asha,
      filters: {
        priority: filters?.priority ?? null,
        status: filters?.status ?? null,
        village: filters?.village ?? null,
      },
      total_items: filtered.length,
      unique_members_due: uniqueMembers,
      summary_by_priority: {
        '1': filtered.filter((i) => i.priority === 1).length,
        '2': filtered.filter((i) => i.priority === 2).length,
        '3': filtered.filter((i) => i.priority === 3).length,
      },
      summary_by_status: {
        overdue: filtered.filter((i) => i.status === 'overdue').length,
        due_today: filtered.filter((i) => i.status === 'due_today').length,
        due_this_week: filtered.filter((i) => i.status === 'due_this_week').length,
      },
      items: filtered,
    };
  }

  async getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut> {
    this.ensureDev();
    await new Promise((r) => globalThis.setTimeout(r, 120));

    const rows = DEV_HOUSEHOLDS.filter((hh) => {
      if (params?.ashaId && hh.asha_id !== params.ashaId) return false;
      if (params?.village && hh.village !== params.village) return false;
      return true;
    });

    return {
      reference_date: DEV_REFERENCE_DATE,
      total: rows.length,
      households: rows,
    };
  }

  async getHousehold(householdId: string): Promise<HouseholdDetailOut> {
    this.ensureDev();
    await new Promise((r) => globalThis.setTimeout(r, 120));
    const detail = getDevHouseholdDetail(householdId);
    if (!detail) {
      throw new ApiClientError(`Unknown household_id: '${householdId}'`, { status: 404 });
    }
    return detail;
  }

  async getMember(memberId: string): Promise<MemberDetailOut> {
    this.ensureDev();
    await new Promise((r) => globalThis.setTimeout(r, 100));
    const detail = getDevMemberDetail(memberId);
    if (!detail) {
      throw new ApiClientError(`Unknown member_id: '${memberId}'`, { status: 404 });
    }
    return detail;
  }

  async getEscalationAlerts(): Promise<{
    items: EscalationAlertItem[];
    isBackendSupported: boolean;
    note?: string;
  }> {
    this.ensureDev();
    return {
      items: DEV_ESCALATION_ALERTS,
      isBackendSupported: false,
      note: 'Showing clearly marked development preview fixtures. Backend escalation endpoint is pending.',
    };
  }
}
