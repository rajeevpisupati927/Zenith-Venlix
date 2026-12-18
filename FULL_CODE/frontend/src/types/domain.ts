/* ==========================================================================
   Domain & API Contract Types for Swasthya Saathi
   Matches FULL_CODE/api/visit_routes.py & docs/API_CONTRACT.md exactly.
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

export interface TriggeringFact {
  field: string;
  label: string;
  value: string;
  source_column: string;
}

export interface VisitExplanation {
  priority_category: 'P1_URGENT_HIGH_RISK' | 'P2_OVERDUE_OR_DUE_TODAY' | 'P3_UPCOMING_THIS_WEEK';
  rule_id: string;
  rule_version: string;
  rule_approval_status: 'UNAPPROVED_DRAFT' | string;
  requires_human_review: boolean;
  human_readable_explanation: string;
  triggering_facts: TriggeringFact[];
  source_record_ids: {
    member_id: string;
    household_id: string;
    asha_id: string;
    visit_key: string;
  };
  protocol_section_ids: string[];
  evaluation_timestamp: string;
}

export type DataQualityFlagType =
  | 'MISSING_REQUIRED_DATE'
  | 'INVALID_DATE'
  | 'MISSING_REFERENCE'
  | 'CONFLICTING_RECORD'
  | 'DUPLICATE_OPERATIONAL_RECORD'
  | 'UNVERIFIED_VALUE';

export interface DataQualityFlag {
  flag_type: DataQualityFlagType;
  field: string;
  severity: 'warning' | 'info';
  message: string;
  raw_value?: string | null;
  source_record_id: string;
  clinical_danger_override: false;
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
  explanation?: VisitExplanation;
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
  data_quality_flags?: DataQualityFlag[];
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
  preferred_language?: string;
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
  | 'followup_note'
  | 'followup_task_upsert'
  | 'care_event_record'
  | 'document_verification_audit'
  | 'household_location_upsert'
  | 'geo_group_upsert'
  | 'route_plan_upsert';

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
  local_relay?: boolean;
}

export type ReferralSmsStatus = 'queued' | 'dispatched_sms';

export interface ReferralSmsOut {
  sms_id: string;
  source_type: 'ai_escalation' | 'high_risk_alert';
  source_ref_id: string;
  asha_id: string;
  household_id: string | null;
  member_id: string | null;
  section_ids: string[];
  sms_body: string;
  status: ReferralSmsStatus;
  created_at: string;
  updated_at: string;
}

// ---- MedShield V2 Phase 1: Follow-up Tasks & Care Event Timeline ----------

export type FollowupTaskStatus = 'PENDING' | 'OVERDUE' | 'RESCHEDULED' | 'COMPLETED';

export interface FollowupTaskOut {
  task_id: string;
  household_id: string;
  member_id: string | null;
  member_name?: string | null;
  asha_id: string;
  source_record_id: string | null;
  title: string;
  due_date: string;
  status: FollowupTaskStatus;
  reason: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  rescheduled_date: string | null;
  reschedule_reason?: string | null;
  actor_id: string;
  version: number;
}

export type CareEventSyncStatus =
  | 'local_only'
  | 'pending_sync'
  | 'synced'
  | 'failed'
  | 'conflict';

export interface CareEventOut {
  event_id: string;
  household_id: string;
  member_id: string | null;
  event_type: string;
  event_payload: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
  actor_id: string;
  source_reference: string | null;
  sync_status: CareEventSyncStatus;
}

export interface TimelineEntryOut {
  id: string;
  source_kind: 'care_event' | 'register_milestone';
  event_type: string;
  title: string;
  occurred_at: string;
  household_id: string;
  member_id: string | null;
  actor_id?: string | null;
  sync_status?: CareEventSyncStatus;
  source_reference?: string | null;
  details: Record<string, unknown>;
}

// ---- MedShield V2 Phase 3: Offline Multilingual Document Scanning & OCR ----

export type OcrLanguageMode = 'auto' | 'en' | 'hi' | 'te';

export type DocumentProcessingStatus =
  | 'captured'
  | 'ocr_running'
  | 'ocr_completed'
  | 'ocr_failed'
  | 'partially_verified'
  | 'verified'
  | 'rejected'
  | 'deleted';

export type VerificationStatus =
  | 'UNVERIFIED'
  | 'CONFIRMED'
  | 'CORRECTED'
  | 'REJECTED';

export interface ImageQualityReport {
  meanLuminance: number;
  sharpnessScore: number;
  width: number;
  height: number;
  warnings: string[];
}

export interface OcrLineResult {
  lineRef: string;
  text: string;
  engine: string;
  script: string;
  confidence: number | null;
  bbox?: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
}

export interface OcrCandidateField {
  field_id: string;
  field_key: string;
  field_label: string;
  extracted_value: string;
  edited_value: string;
  unit: string | null;
  script: string;
  ocr_confidence: number | null;
  line_ref: string | null;
  bbox_json: string | null;
  verification_status: VerificationStatus;
  low_confidence_warning: boolean;
}

export interface ScannedDocumentOut {
  document_id: string;
  household_id: string;
  member_id: string | null;
  asha_id: string;
  image_rel_path: string;
  image_sha256: string;
  image_width: number;
  image_height: number;
  quality_warnings_json: string;
  language_mode: OcrLanguageMode;
  detected_script: string | null;
  ocr_engine: string | null;
  processing_status: DocumentProcessingStatus;
  raw_ocr_text: string | null;
  ocr_confidence_mean: number | null;
  ocr_latency_ms: number | null;
  candidate_fields_json: string;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface VerifiedObservationOut {
  observation_id: string;
  document_id: string;
  household_id: string;
  member_id: string | null;
  asha_id: string;
  field_key: string;
  field_label: string;
  extracted_raw_value: string | null;
  verified_value: string;
  unit: string | null;
  verification_status: 'CONFIRMED' | 'CORRECTED';
  ocr_confidence: number | null;
  source_line_ref: string | null;
  verified_by: string;
  verified_at: string;
  sync_status: CareEventSyncStatus;
}

export interface DocumentAuditLogOut {
  audit_id: string;
  document_id: string;
  household_id: string;
  member_id: string | null;
  actor_id: string;
  action: 'CAPTURED' | 'OCR_RUN' | 'CONFIRMED' | 'CORRECTED' | 'REJECTED' | 'DELETED';
  field_key: string | null;
  previous_value: string | null;
  new_value: string | null;
  ocr_confidence: number | null;
  notes: string | null;
  created_at: string;
}

// ---- MedShield V2 Phase 4: Offline Geographic Household Planning -----------

export type LocationVerificationStatus =
  | 'LOCATION_MISSING'
  | 'UNVERIFIED'
  | 'VERIFIED';

export type LocationCaptureSource =
  | 'device_gps'
  | 'manual_entry'
  | 'manual_correction';

export interface HouseholdLocationOut {
  household_id: string;
  house_no?: string;
  head_name?: string;
  village?: string;
  asha_id?: string;
  highest_priority?: VisitPriority | null;
  due_items_count?: number;
  open_followup_tasks_count?: number;
  verified_observations_count?: number;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  captured_at: string | null;
  capture_source: LocationCaptureSource | null;
  verification_status: LocationVerificationStatus;
  captured_by: string | null;
  verified_by: string | null;
  verified_at: string | null;
  device_ref: string | null;
  correction_reason: string | null;
  version: number;
  updated_at: string | null;
  sync_status: CareEventSyncStatus;
}

export interface HouseholdLocationAuditOut {
  audit_id: string;
  household_id: string;
  actor_id: string;
  action: 'CAPTURED_GPS' | 'MANUAL_ENTRY' | 'MANUAL_CORRECTION' | 'VERIFIED' | 'REJECTED';
  previous_json: string | null;
  new_json: string;
  reason: string | null;
  created_at: string;
}

export interface GeoGroupOut {
  group_id: string;
  asha_id: string;
  name: string;
  radius_km: number;
  is_manual: boolean;
  member_household_ids: string[];
  centroid_lat: number | null;
  centroid_lng: number | null;
  version: number;
  created_at: string;
  updated_at: string;
  sync_status: CareEventSyncStatus;
}

export type RoutePlanStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type RouteStopVisitStatus = 'PENDING' | 'VISITED' | 'SKIPPED';

export interface RouteStopOut {
  stop_id: string;
  route_id: string;
  household_id: string;
  house_no?: string;
  head_name?: string;
  village?: string;
  latitude?: number | null;
  longitude?: number | null;
  stop_order: number;
  highest_priority_snapshot: VisitPriority | null;
  due_count_snapshot: number;
  live_pending_visits_count?: number;
  live_highest_priority?: VisitPriority | null;
  live_open_followup_tasks_count?: number;
  live_verified_observations_count?: number;
  location_verification_status?: LocationVerificationStatus;
  straight_line_from_prev_km: number;
  visit_status: RouteStopVisitStatus;
  visited_at: string | null;
  notes: string | null;
  updated_at: string;
}

export interface RoutePlanOut {
  route_id: string;
  asha_id: string;
  plan_date: string;
  name: string;
  total_straight_line_km: number;
  distance_kind: 'straight_line_haversine';
  clinical_tier_enforced: true;
  status: RoutePlanStatus;
  start_lat: number | null;
  start_lng: number | null;
  stops: RouteStopOut[];
  version: number;
  created_at: string;
  updated_at: string;
  sync_status: CareEventSyncStatus;
}

export interface RouteAuditLogOut {
  audit_id: string;
  route_id: string;
  household_id: string | null;
  actor_id: string;
  action: 'CREATED' | 'REORDERED' | 'STOP_VISITED' | 'STOP_SKIPPED' | 'COMPLETED' | 'ARCHIVED';
  detail_json: string;
  created_at: string;
}
