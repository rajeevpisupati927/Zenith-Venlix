/* ==========================================================================
   Domain & API Contract Types for Swasthya Saathi
   Matches FULL_CODE/api/visit_routes.py & FULL_CODE/docs/API_CONTRACT.md exactly.
   ========================================================================== */

export type DataSourceMode = 'offline_sqlite' | 'dev_mock' | 'live_api';

// ---- Roles & Authentication ------------------------------------------------

export const CONFIRMED_ROLES = ['ASHA_WORKER'] as const;
export type ConfirmedRole = (typeof CONFIRMED_ROLES)[number];

/**
 * Role is a string so future or unrecognized backend roles can be safely
 * routed to the Access Pending screen without rewriting auth UI.
 */
export type UserRole = ConfirmedRole | (string & {});

export interface AuthUser {
  id: string;
  identifier: string; // Username or mobile number
  displayName: string;
  role: UserRole;
  ashaId?: string;
  assignedVillages?: string[];
  isDevelopmentPreview?: boolean;
}

export interface AuthSession {
  user: AuthUser;
  issuedAt: string;
  expiresAt?: string;
  rememberMe: boolean;
  source: 'dev_preview' | 'backend_api' | 'offline_sqlite';
}

export interface AuthenticatedUserOut {
  id: string;
  identifier: string;
  display_name: string;
  role: UserRole;
  asha_id: string;
  assigned_villages: string[];
  households_count: number;
  members_count: number;
}

export interface AshaLoginOut {
  reference_date: string;
  user: AuthenticatedUserOut;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_NOT_PROVISIONED'
  | 'SESSION_EXPIRED'
  | 'NETWORK_ERROR'
  | 'VALIDATION_ERROR'
  | 'NOT_CONFIGURED'
  | 'UNKNOWN_ERROR';

export class AuthServiceError extends Error {
  readonly code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = 'AuthServiceError';
    this.code = code;
  }
}

// ---- Vidwan Data Engine (/v1/data/*) ---------------------------------------

export type VisitPriority = 1 | 2 | 3;
export type VisitStatus = 'overdue' | 'due_today' | 'due_this_week';

export interface ServiceCounts {
  ashas: number;
  households: number;
  members: number;
  visit_list_items: number;
}

export interface DataHealthOut {
  status: string;
  service: string;
  reference_date: string;
  offline: boolean;
  synthetic_data_only: boolean;
  counts: ServiceCounts;
}

export interface AshaOut {
  asha_id: string;
  asha_name: string;
  villages: string[];
  households_count: number;
  members_count: number;
}

export interface AshaListOut {
  reference_date: string;
  total: number;
  ashas: AshaOut[];
}

export interface VisitItemOut {
  member_id: string;
  member_name: string;
  household_id: string;
  house_no: string;
  village: string;
  asha_id: string;
  due_item: string;
  priority: VisitPriority;
  status: VisitStatus;
  due_date: string | null;
  is_high_risk: boolean;
  source_section: string;
  rule_id: string;
  completed_at?: string | null;
  completion_notes?: string | null;
}

export interface VisitListFilters {
  priority?: VisitPriority;
  status?: VisitStatus;
  village?: string;
}

export interface VisitListOut {
  reference_date: string;
  asha: AshaOut;
  filters: Record<string, unknown>;
  total_items: number;
  unique_members_due: number;
  summary_by_priority: Record<string, number>;
  summary_by_status: Record<string, number>;
  items: VisitItemOut[];
  completed_items_count?: number;
  completed_items?: VisitItemOut[];
}

export interface VisitCompletionResult {
  completion_id: string;
  visit_key: string;
  member_id: string;
  due_item: string;
  asha_id: string;
  completed_at: string;
  notes: string | null;
}

export interface OfflinePackageStatusOut {
  package_version: string;
  schema_version: number;
  reference_date: string;
  last_evaluated_date?: string;
  generated_at: string;
  imported_at: string;
  source_checksum: string;
  integrity_ok: boolean;
  counts: {
    ashas: number;
    households: number;
    members: number;
    visits: number;
  };
}

export interface HouseholdSummaryOut {
  household_id: string;
  house_no: string;
  village: string;
  asha_id: string;
  asha_name: string;
  head_member_id: string;
  head_name: string;
  members_count: number;
  due_items_count: number | null;
  highest_priority: VisitPriority | null;
}

export interface HouseholdListOut {
  reference_date: string;
  total: number;
  households: HouseholdSummaryOut[];
}

export interface HouseholdMemberSummaryOut {
  member_id: string;
  name: string;
  relation: string;
  sex: string;
  dob: string | null;
  pregnant: string | null;
  ncd_condition: string | null;
  due_items_count: number;
  highest_priority: VisitPriority | null;
}

export interface HouseholdDetailOut {
  reference_date: string;
  household: HouseholdSummaryOut;
  members: HouseholdMemberSummaryOut[];
  due_items: VisitItemOut[];
}

export interface MemberProfileOut {
  member_id: string;
  name: string;
  relation: string;
  sex: string;
  dob: string | null;
  age_days: number | null;
  household_id: string;
  house_no: string;
  village: string;
  asha_id: string;
  asha_name: string;
  pregnant: string | null;
  lmp_date: string | null;
  edd: string | null;
  anc_visits_count: number;
  last_anc_bp: string | null;
  last_hb_gdl: number | null;
  td_booster_eligible: string | null;
  td_doses: Record<string, string | null>;
  place_of_delivery: string | null;
  birth_weight_kg: number | null;
  hbnc_visits_done: number[];
  child_vaccines: Record<string, string | null>;
  last_muac_cm: number | null;
  last_muac_date: string | null;
  bilateral_pitting_oedema: string | null;
  ncd_condition: string | null;
  last_bp_check_date: string | null;
  last_bp_reading: string | null;
  last_sugar_check_date: string | null;
  last_rbs_mg_dl: number | null;
}

export interface MemberDetailOut {
  reference_date: string;
  member: MemberProfileOut;
  due_items_count: number;
  due_items: VisitItemOut[];
}

// ---- Akhil AI/ML Integration Contracts (/v1/health, /v1/ask, /v1/sections/{id}) ----

export interface AIHealthOut {
  status: string;
  offline?: boolean;
  model?: string;
  [key: string]: unknown;
}

export interface AIAskRequest {
  question_text: string;
  member_id?: string;
}

export interface AIAskResponse {
  question_id?: string;
  answer_text: string;
  cited_section_ids: string[];
  escalate: boolean;
  refused: boolean;
  latency_ms?: number;
  redirect_target?: string;
  metadata?: Record<string, unknown>;
}

export interface ProtocolSectionOut {
  section_id: string;
  title?: string;
  content: string;
  document?: string;
}

export interface ChatMessageItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  cited_section_ids?: string[];
  escalate?: boolean;
  refused?: boolean;
  latency_ms?: number;
  isPreviewOnly?: boolean;
  error?: string;
  metadata?: Record<string, unknown>;
}

// ---- Escalation Alerts & Refusal Cards (Flexible UI Models) ----------------

export type AlertSeverity = 'critical' | 'high' | 'moderate' | 'info';
export type AlertStatus = 'open' | 'acknowledged' | 'referred' | 'resolved';

export interface EscalationAlertItem {
  id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  status: AlertStatus;
  source_section?: string;
  member_id?: string;
  member_name?: string;
  household_id?: string;
  village?: string;
  trigger_source: string;
  recommended_action?: string;
  recorded_at: string;
  isDevelopmentFixture?: boolean;
}

export interface RefusalCardData {
  id: string;
  query_text?: string;
  reason_label?: string;
  message: string;
  redirect_to?: string;
  cited_section_ids?: string[];
  timestamp?: string;
  extra_fields?: Record<string, string | number | boolean | null>;
  isDevelopmentFixture?: boolean;
}

// ---- Stretch Goals: Follow-up Notes & Offline-First Sync Queue --------------

export interface FollowupNoteOut {
  note_id: string;
  asha_id: string;
  household_id: string;
  member_id: string | null;
  member_name?: string | null;
  note_text: string;
  note_language: string;
  created_at: string;
  updated_at: string;
}

export type SyncOperationType =
  | 'visit_completion'
  | 'alert_status_update'
  | 'followup_note';

export type SyncOperationStatus =
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'conflict';

export interface SyncQueueItemOut {
  operation_id: string;
  operation_type: SyncOperationType;
  entity_key: string;
  asha_id: string;
  status: SyncOperationStatus;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  conflict_detail: string | null;
  server_ack_id: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
}

export interface SyncStatusSummary {
  pending: number;
  syncing: number;
  synced: number;
  failed: number;
  conflict: number;
  totalActionable: number;
  networkConnected: boolean;
  networkType: string;
  backendReachable: boolean | null;
  lastSyncAttemptAt: string | null;
  lastSuccessfulSyncAt: string | null;
  lastError: string | null;
}

export interface SyncReceiptItem {
  operation_id: string;
  operation_type: SyncOperationType;
  entity_key: string;
  status: 'accepted' | 'duplicate' | 'conflict' | 'rejected';
  server_ack_id?: string | null;
  detail?: string | null;
  server_state?: Record<string, unknown> | null;
}

export interface SyncBatchResponse {
  server_time: string;
  asha_id: string;
  total_received: number;
  accepted_count: number;
  duplicate_count: number;
  conflict_count: number;
  rejected_count: number;
  receipts: SyncReceiptItem[];
}
