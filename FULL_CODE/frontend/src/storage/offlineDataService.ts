/**
 * Offline SQLite-backed Data Service (Vidwan Phase 5 TypeScript Service Interfaces).
 * Provides deterministic, fast, read/write local storage with zero FastAPI runtime dependency.
 */

import {
  AlertStatus,
  AshaListOut,
  AshaOut,
  CareEventOut,
  CareEventSyncStatus,
  DataHealthOut,
  DocumentAuditLogOut,
  DocumentProcessingStatus,
  EscalationAlertItem,
  FollowupNoteOut,
  FollowupTaskOut,
  FollowupTaskStatus,
  GeoGroupOut,
  HouseholdDetailOut,
  HouseholdListOut,
  HouseholdLocationAuditOut,
  HouseholdLocationOut,
  HouseholdMemberSummaryOut,
  HouseholdSummaryOut,
  LocationCaptureSource,
  LocationVerificationStatus,
  MemberDetailOut,
  MemberProfileOut,
  OcrCandidateField,
  OcrLanguageMode,
  OfflinePackageStatusOut,
  ReferralSmsOut,
  ReferralSmsStatus,
  RouteAuditLogOut,
  RoutePlanOut,
  RoutePlanStatus,
  RouteStopOut,
  RouteStopVisitStatus,
  ScannedDocumentOut,
  SyncOperationType,
  TimelineEntryOut,
  VerifiedObservationOut,
  VisitCompletionResult,
  VisitExplanation,
  VisitItemOut,
  VisitListFilters,
  VisitListOut,
  VisitPriority,
  VisitStatus,
} from '../types/domain';
import { diffDaysIso, parseIsoEpochDay } from '../data_engine/config';
import {
  buildPrioritySafeRouteSequence,
  clusterVerifiedHouseholds,
  recalculateRouteDistances,
  validateCoordinates,
} from '../utils/geospatial';
import { getOperationalDateIso } from '../utils/operationalDate';
import { MAX_REFERRAL_SMS_CHARS } from '../utils/referralSms';
import { recalculateVisitsFromStoredRegister } from './dataPackageImporter';
import { ensureOfflineDatabaseReady } from './offlineBootstrap';
import { SqliteDatabase } from './sqliteDriver';

interface AshaRow {
  asha_id: string;
  asha_name: string;
  villages_json: string;
  households_count: number;
  members_count: number;
}

interface VisitJoinRow {
  visit_key: string;
  member_id: string;
  member_name: string;
  household_id: string;
  house_no: string;
  village: string;
  asha_id: string;
  due_item: string;
  priority: number;
  status: string;
  due_date: string | null;
  is_high_risk: number;
  source_section: string;
  rule_id: string;
  rule_version?: string | null;
  explanation_json?: string | null;
  completed_at: string | null;
  completion_notes: string | null;
}

const ALLOWED_TASK_TRANSITIONS: Record<FollowupTaskStatus, FollowupTaskStatus[]> = {
  PENDING: ['PENDING', 'OVERDUE', 'RESCHEDULED', 'COMPLETED'],
  OVERDUE: ['OVERDUE', 'RESCHEDULED', 'COMPLETED'],
  RESCHEDULED: ['RESCHEDULED', 'OVERDUE', 'COMPLETED'],
  COMPLETED: ['COMPLETED'],
};

function mapAshaRow(row: AshaRow): AshaOut {
  return {
    asha_id: row.asha_id,
    asha_name: row.asha_name,
    villages: JSON.parse(row.villages_json) as string[],
    households_count: Number(row.households_count),
    members_count: Number(row.members_count),
  };
}

function mapVisitRow(row: VisitJoinRow): VisitItemOut {
  let explanation: VisitExplanation | undefined;
  if (row.explanation_json) {
    try {
      explanation = JSON.parse(row.explanation_json) as VisitExplanation;
    } catch {
      explanation = undefined;
    }
  }
  return {
    member_id: row.member_id,
    member_name: row.member_name,
    household_id: row.household_id,
    house_no: row.house_no,
    village: row.village,
    asha_id: row.asha_id,
    due_item: row.due_item,
    priority: Number(row.priority) as VisitPriority,
    status: row.status as VisitStatus,
    due_date: row.due_date ?? null,
    is_high_risk: Boolean(row.is_high_risk),
    source_section: row.source_section,
    rule_id: row.rule_id,
    completed_at: row.completed_at ?? null,
    completion_notes: row.completion_notes ?? null,
    explanation,
  };
}

const CREDENTIAL_KEY_RE = /(password|token|secret|pin|credential|auth_header)/i;

function createOperationId(prefix: string): string {
  const uuid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `OP-${prefix}-${uuid}`;
}

function sanitizeSyncPayload(payload: Record<string, unknown>): string {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(payload)) {
    if (CREDENTIAL_KEY_RE.test(key)) continue;
    clean[key] = val;
  }
  return JSON.stringify(clean);
}

async function enqueueSyncOperationInTx(
  db: SqliteDatabase,
  params: {
    prefix: string;
    operationType: SyncOperationType;
    entityKey: string;
    ashaId: string;
    payload: Record<string, unknown>;
    createdAt: string;
  },
): Promise<string> {
  const operationId = createOperationId(params.prefix);
  const payloadJson = sanitizeSyncPayload(params.payload);
  await db.run(
    `INSERT INTO sync_queue (
      operation_id, operation_type, entity_key, asha_id, payload_json,
      status, retry_count, next_retry_at, last_error, conflict_detail,
      server_ack_id, created_at, updated_at, synced_at
    ) VALUES (?, ?, ?, ?, ?, 'pending', 0, NULL, NULL, NULL, NULL, ?, ?, NULL);`,
    [
      operationId,
      params.operationType,
      params.entityKey,
      params.ashaId,
      payloadJson,
      params.createdAt,
      params.createdAt,
    ],
  );
  return operationId;
}

export class OfflineSqliteDataService {
  private readonly customDb?: SqliteDatabase;
  private readonly dateProvider: () => string;
  private recalcPromise: Promise<void> | null = null;
  private readonly mutationListeners = new Set<() => void>();

  constructor(customDb?: SqliteDatabase, dateProvider: () => string = getOperationalDateIso) {
    this.customDb = customDb;
    this.dateProvider = dateProvider;
  }

  subscribeMutations(listener: () => void): () => void {
    this.mutationListeners.add(listener);
    return () => this.mutationListeners.delete(listener);
  }

  notifyMutations(): void {
    this.mutationListeners.forEach((cb) => cb());
  }

  async resolveDb(): Promise<SqliteDatabase> {
    const { db } = await this.getDb();
    return db;
  }

  private getOperationalDate(): string {
    return this.dateProvider();
  }

  private async getDb(): Promise<{ db: SqliteDatabase; operationalDate: string }> {
    const db = this.customDb ?? (await ensureOfflineDatabaseReady()).db;
    const operationalDate = this.getOperationalDate();

    const meta = await db.query<{ last_evaluated_date: string | null }>(
      `SELECT last_evaluated_date FROM data_package_metadata WHERE package_id = 'active';`,
    );
    if (meta.length > 0 && meta[0].last_evaluated_date !== operationalDate) {
      if (!this.recalcPromise) {
        this.recalcPromise = recalculateVisitsFromStoredRegister(db, operationalDate)
          .then(() => undefined)
          .finally(() => {
            this.recalcPromise = null;
          });
      }
      await this.recalcPromise;
    }

    return { db, operationalDate };
  }

  async getPackageStatus(): Promise<OfflinePackageStatusOut> {
    const { db } = await this.getDb();
    const rows = await db.query<{
      package_version: string;
      schema_version: number;
      reference_date: string;
      last_evaluated_date: string | null;
      generated_at: string;
      imported_at: string;
      source_checksum: string;
      ashas_count: number;
      households_count: number;
      members_count: number;
      visits_count: number;
    }>(`SELECT * FROM data_package_metadata WHERE package_id = 'active';`);

    if (rows.length === 0) {
      throw new Error('Offline data package metadata is not initialized.');
    }
    const meta = rows[0];
    const integrity = await db.integrityCheck();

    return {
      package_version: meta.package_version,
      schema_version: Number(meta.schema_version),
      reference_date: meta.reference_date,
      last_evaluated_date: meta.last_evaluated_date ?? undefined,
      generated_at: meta.generated_at,
      imported_at: meta.imported_at,
      source_checksum: meta.source_checksum,
      integrity_ok: integrity.ok,
      counts: {
        ashas: Number(meta.ashas_count),
        households: Number(meta.households_count),
        members: Number(meta.members_count),
        visits: Number(meta.visits_count),
      },
    };
  }

  async getHealth(): Promise<DataHealthOut> {
    const status = await this.getPackageStatus();
    const operationalDate = this.getOperationalDate();
    return {
      status: status.integrity_ok ? 'ok' : 'degraded',
      service: 'swasthya-saathi-offline-sqlite',
      reference_date: operationalDate,
      offline: true,
      synthetic_data_only: true,
      counts: {
        ashas: status.counts.ashas,
        households: status.counts.households,
        members: status.counts.members,
        visit_list_items: status.counts.visits,
      },
    };
  }

  async getAshas(): Promise<AshaListOut> {
    const { db, operationalDate } = await this.getDb();
    const rows = await db.query<AshaRow>(
      `SELECT asha_id, asha_name, villages_json, households_count, members_count
       FROM asha ORDER BY asha_id ASC;`,
    );
    const ashas = rows.map(mapAshaRow);
    return {
      reference_date: operationalDate,
      total: ashas.length,
      ashas,
    };
  }

  async getVisitList(ashaId: string, filters?: VisitListFilters): Promise<VisitListOut> {
    const { db, operationalDate } = await this.getDb();
    const aid = (ashaId ?? '').trim();
    const ashaRows = await db.query<AshaRow>(
      `SELECT asha_id, asha_name, villages_json, households_count, members_count
       FROM asha WHERE asha_id = ?;`,
      [aid],
    );
    if (ashaRows.length === 0) {
      throw new Error(`Unknown asha_id: '${ashaId}'`);
    }
    const asha = mapAshaRow(ashaRows[0]);

    if (filters?.priority !== undefined && ![1, 2, 3].includes(filters.priority)) {
      throw new Error(`priority must be one of [1, 2, 3], got ${filters.priority}`);
    }
    if (
      filters?.status &&
      !['overdue', 'due_today', 'due_this_week'].includes(filters.status)
    ) {
      throw new Error(`Invalid status filter: '${filters.status}'`);
    }
    if (filters?.village && !asha.villages.includes(filters.village.trim())) {
      throw new Error(`Village '${filters.village}' is not assigned to ASHA ${aid}`);
    }

    const whereClauses = ['v.asha_id = ?'];
    const params: Array<string | number> = [aid];

    if (filters?.priority !== undefined) {
      whereClauses.push('v.priority = ?');
      params.push(filters.priority);
    }
    if (filters?.status) {
      whereClauses.push('v.status = ?');
      params.push(filters.status);
    }
    if (filters?.village) {
      whereClauses.push('v.village = ?');
      params.push(filters.village.trim());
    }

    const allRows = await db.query<VisitJoinRow>(
      `SELECT v.*, vc.completed_at, vc.notes AS completion_notes
       FROM visit v
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY v.priority ASC, v.village ASC, v.house_no ASC, v.member_id ASC, v.due_item ASC;`,
      params,
    );

    const pendingItems: VisitItemOut[] = [];
    const completedItems: VisitItemOut[] = [];
    for (const r of allRows) {
      const mapped = mapVisitRow(r);
      if (mapped.completed_at) {
        completedItems.push(mapped);
      } else {
        pendingItems.push(mapped);
      }
    }

    const summaryByPriority: Record<string, number> = {
      '1': pendingItems.filter((i) => i.priority === 1).length,
      '2': pendingItems.filter((i) => i.priority === 2).length,
      '3': pendingItems.filter((i) => i.priority === 3).length,
    };
    const summaryByStatus: Record<string, number> = {
      overdue: pendingItems.filter((i) => i.status === 'overdue').length,
      due_today: pendingItems.filter((i) => i.status === 'due_today').length,
      due_this_week: pendingItems.filter((i) => i.status === 'due_this_week').length,
    };

    return {
      reference_date: operationalDate,
      asha,
      filters: {
        priority: filters?.priority ?? null,
        status: filters?.status ?? null,
        village: filters?.village ?? null,
      },
      total_items: pendingItems.length,
      unique_members_due: new Set(pendingItems.map((i) => i.member_id)).size,
      summary_by_priority: summaryByPriority,
      summary_by_status: summaryByStatus,
      items: pendingItems,
      completed_items_count: completedItems.length,
      completed_items: completedItems,
    };
  }

  async completeVisit(params: {
    memberId: string;
    dueItem: string;
    ashaId: string;
    notes?: string;
  }): Promise<VisitCompletionResult> {
    const { db } = await this.getDb();
    const memberId = params.memberId.trim();
    const dueItem = params.dueItem.trim();
    const ashaId = params.ashaId.trim();
    const visitKey = `${memberId}::${dueItem}`;
    const notes = params.notes?.trim() || null;

    const result = await db.transaction(async () => {
      const visitRows = await db.query<{ visit_key: string; asha_id: string; household_id: string }>(
        `SELECT visit_key, asha_id, household_id FROM visit WHERE visit_key = ?;`,
        [visitKey],
      );
      if (visitRows.length === 0) {
        throw new Error(`Visit item '${visitKey}' does not exist in the local register.`);
      }
      if (visitRows[0].asha_id !== ashaId) {
        throw new Error(`Visit item '${visitKey}' is not assigned to ASHA ${ashaId}.`);
      }

      const existing = await db.query<{ completion_id: string; completed_at: string }>(
        `SELECT completion_id, completed_at FROM visit_completion WHERE visit_key = ?;`,
        [visitKey],
      );
      if (existing.length > 0) {
        throw new Error(
          `Visit '${dueItem}' for member ${memberId} was already completed at ${existing[0].completed_at}.`,
        );
      }

      const completionId = `VC-${memberId}-${dueItem}-${Date.now()}`;
      const completedAt = new Date().toISOString();

      await db.run(
        `INSERT INTO visit_completion (completion_id, visit_key, member_id, due_item, asha_id, completed_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [completionId, visitKey, memberId, dueItem, ashaId, completedAt, notes],
      );

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, 'VISIT_COMPLETED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          `CE-${completionId}`,
          visitRows[0].household_id,
          memberId,
          JSON.stringify({ completion_id: completionId, due_item: dueItem, notes }),
          completedAt,
          completedAt,
          ashaId,
          visitKey,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'VC',
        operationType: 'visit_completion',
        entityKey: visitKey,
        ashaId,
        createdAt: completedAt,
        payload: {
          completion_id: completionId,
          visit_key: visitKey,
          member_id: memberId,
          due_item: dueItem,
          asha_id: ashaId,
          completed_at: completedAt,
          notes,
          client_updated_at: completedAt,
        },
      });

      return {
        completion_id: completionId,
        visit_key: visitKey,
        member_id: memberId,
        due_item: dueItem,
        asha_id: ashaId,
        completed_at: completedAt,
        notes,
      };
    });
    this.notifyMutations();
    return result;
  }

  async getHouseholds(params?: { ashaId?: string; village?: string }): Promise<HouseholdListOut> {
    const { db, operationalDate } = await this.getDb();
    const whereClauses: string[] = [];
    const sqlParams: Array<string | number> = [];

    if (params?.ashaId) {
      const aid = params.ashaId.trim();
      const checkAsha = await db.query<{ asha_id: string }>(
        `SELECT asha_id FROM asha WHERE asha_id = ?;`,
        [aid],
      );
      if (checkAsha.length === 0) {
        throw new Error(`Unknown asha_id: '${params.ashaId}'`);
      }
      whereClauses.push('h.asha_id = ?');
      sqlParams.push(aid);
    }

    if (params?.village) {
      whereClauses.push('h.village = ?');
      sqlParams.push(params.village.trim());
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const rows = await db.query<{
      household_id: string;
      house_no: string;
      village: string;
      asha_id: string;
      asha_name: string;
      head_member_id: string;
      head_name: string;
      members_count: number;
      due_items_count: number;
      highest_priority: number | null;
    }>(
      `SELECT
         h.household_id, h.house_no, h.village, h.asha_id, a.asha_name,
         h.head_member_id, h.head_name, h.members_count,
         COUNT(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN 1 END) AS due_items_count,
         MIN(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN v.priority END) AS highest_priority
       FROM household h
       JOIN asha a ON a.asha_id = h.asha_id
       LEFT JOIN visit v ON v.household_id = h.household_id
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       ${whereSql}
       GROUP BY h.household_id
       ORDER BY h.household_id ASC;`,
      sqlParams,
    );

    const households: HouseholdSummaryOut[] = rows.map((r) => ({
      household_id: r.household_id,
      house_no: r.house_no,
      village: r.village,
      asha_id: r.asha_id,
      asha_name: r.asha_name,
      head_member_id: r.head_member_id,
      head_name: r.head_name,
      members_count: Number(r.members_count),
      due_items_count: Number(r.due_items_count ?? 0),
      highest_priority: r.highest_priority !== null ? (Number(r.highest_priority) as VisitPriority) : null,
    }));

    return {
      reference_date: operationalDate,
      total: households.length,
      households,
    };
  }

  async getHousehold(householdId: string): Promise<HouseholdDetailOut> {
    const { db, operationalDate } = await this.getDb();
    const hid = (householdId ?? '').trim();

    const hhRows = await db.query<{
      household_id: string;
      house_no: string;
      village: string;
      asha_id: string;
      asha_name: string;
      head_member_id: string;
      head_name: string;
      members_count: number;
    }>(
      `SELECT h.household_id, h.house_no, h.village, h.asha_id, a.asha_name,
              h.head_member_id, h.head_name, h.members_count
       FROM household h
       JOIN asha a ON a.asha_id = h.asha_id
       WHERE h.household_id = ?;`,
      [hid],
    );
    if (hhRows.length === 0) {
      throw new Error(`Unknown household_id: '${householdId}'`);
    }

    const memberRows = await db.query<{
      member_id: string;
      name: string;
      relation: string;
      sex: string;
      dob: string | null;
      pregnant: string | null;
      ncd_condition: string | null;
      due_items_count: number;
      highest_priority: number | null;
    }>(
      `SELECT
         m.member_id, m.name, m.relation, m.sex, m.dob, m.pregnant, m.ncd_condition,
         COUNT(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN 1 END) AS due_items_count,
         MIN(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN v.priority END) AS highest_priority
       FROM member m
       LEFT JOIN visit v ON v.member_id = m.member_id
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       WHERE m.household_id = ?
       GROUP BY m.member_id
       ORDER BY m.rowid ASC;`,
      [hid],
    );

    const visitRows = await db.query<VisitJoinRow>(
      `SELECT v.*, vc.completed_at, vc.notes AS completion_notes
       FROM visit v
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       WHERE v.household_id = ?
       ORDER BY v.priority ASC, v.member_id ASC, v.due_item ASC;`,
      [hid],
    );

    const dueItems = visitRows.map(mapVisitRow);
    const pendingCount = dueItems.filter((i) => !i.completed_at).length;
    const highestPrio = dueItems
      .filter((i) => !i.completed_at)
      .reduce<VisitPriority | null>((acc, i) => (acc === null || i.priority < acc ? i.priority : acc), null);

    const members: HouseholdMemberSummaryOut[] = memberRows.map((m) => ({
      member_id: m.member_id,
      name: m.name,
      relation: m.relation,
      sex: m.sex,
      dob: m.dob ?? null,
      pregnant: m.pregnant ?? null,
      ncd_condition: m.ncd_condition ?? null,
      due_items_count: Number(m.due_items_count ?? 0),
      highest_priority: m.highest_priority !== null ? (Number(m.highest_priority) as VisitPriority) : null,
    }));

    const hh = hhRows[0];
    return {
      reference_date: operationalDate,
      household: {
        household_id: hh.household_id,
        house_no: hh.house_no,
        village: hh.village,
        asha_id: hh.asha_id,
        asha_name: hh.asha_name,
        head_member_id: hh.head_member_id,
        head_name: hh.head_name,
        members_count: Number(hh.members_count),
        due_items_count: pendingCount,
        highest_priority: highestPrio,
      },
      members,
      due_items: dueItems,
    };
  }

  async getMember(memberId: string): Promise<MemberDetailOut> {
    const { db, operationalDate } = await this.getDb();
    const mid = (memberId ?? '').trim();
    const rows = await db.query<{ raw_json: string }>(
      `SELECT raw_json FROM member WHERE member_id = ?;`,
      [mid],
    );
    if (rows.length === 0) {
      throw new Error(`Unknown member_id: '${memberId}'`);
    }

    const member = JSON.parse(rows[0].raw_json) as MemberProfileOut;
    if (member.dob) {
      member.age_days = diffDaysIso(operationalDate, member.dob);
    }
    const visitRows = await db.query<VisitJoinRow>(
      `SELECT v.*, vc.completed_at, vc.notes AS completion_notes
       FROM visit v
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       WHERE v.member_id = ?
       ORDER BY v.priority ASC, v.due_item ASC;`,
      [mid],
    );
    const dueItems = visitRows.map(mapVisitRow);

    return {
      reference_date: operationalDate,
      member,
      due_items_count: dueItems.filter((i) => !i.completed_at).length,
      due_items: dueItems,
    };
  }

  /**
   * Clean local member context payload prepared for on-device AI workflows.
   */
  async getMemberContextForAI(memberId: string): Promise<MemberDetailOut> {
    return this.getMember(memberId);
  }

  /**
   * Returns deterministic VIS-2.3 / VIS-5.1 high-risk follow-up alerts from local SQLite
   * merged with persisted acknowledgements/referrals in alert_acknowledgement.
   * Does NOT fabricate Akhil's ESC free-text AI escalation alerts.
   */
  async getEscalationAlerts(ashaId?: string): Promise<{
    items: EscalationAlertItem[];
    isBackendSupported: boolean;
    note?: string;
  }> {
    const { db, operationalDate } = await this.getDb();
    const aid = ashaId?.trim();
    const params: Array<string> = [];
    const ashaFilter = aid ? 'AND v.asha_id = ?' : '';
    if (aid) params.push(aid);

    const highRiskRows = await db.query<{
      member_id: string;
      member_name: string;
      household_id: string;
      village: string;
      asha_id: string;
      due_item: string;
      source_section: string;
      status: string;
    }>(
      `SELECT v.member_id, v.member_name, v.household_id, v.village, v.asha_id,
              v.due_item, v.source_section, v.status
       FROM visit v
       WHERE v.priority = 1 AND v.is_high_risk = 1 ${ashaFilter}
       ORDER BY
         CASE WHEN v.due_item = 'HRP-followup' THEN 0 ELSE 1 END,
         v.village ASC, v.member_id ASC, v.due_item ASC;`,
      params,
    );

    const ackRows = await db.query<{
      alert_id: string;
      status: string;
      updated_at: string;
    }>(
      aid
        ? `SELECT alert_id, status, updated_at FROM alert_acknowledgement WHERE asha_id = ?;`
        : `SELECT alert_id, status, updated_at FROM alert_acknowledgement;`,
      aid ? [aid] : [],
    );
    const ackMap = new Map(ackRows.map((a) => [a.alert_id, a]));

    // Deduplicate to one high-risk alert per member (prioritizing HRP-followup)
    const seenMembers = new Set<string>();
    const items: EscalationAlertItem[] = [];
    for (const r of highRiskRows) {
      if (seenMembers.has(r.member_id)) continue;
      seenMembers.add(r.member_id);

      const alertId = `VIS-HR-${r.member_id}`;
      const persisted = ackMap.get(alertId);
      const isHrp = r.due_item === 'HRP-followup';

      items.push({
        id: alertId,
        severity: isHrp ? 'critical' : 'high',
        title: isHrp
          ? `High-Risk Pregnancy Follow-Up (${r.member_name})`
          : `Priority-1 High-Risk Visit (${r.member_name})`,
        description: isHrp
          ? `Registered high-risk pregnancy indicator (${r.source_section}). Confirm MO/FRU referral completion and screen for danger signs.`
          : `High-risk member with ${r.due_item} (${r.status}) per ${r.source_section}.`,
        status: (persisted?.status as AlertStatus) ?? 'open',
        source_section: r.source_section,
        member_id: r.member_id,
        member_name: r.member_name,
        household_id: r.household_id,
        village: r.village,
        trigger_source: `${r.source_section} Offline Register Rule`,
        recommended_action: isHrp
          ? 'Verify MO/FRU referral and escalate immediately if any ESC danger sign is present.'
          : 'Prioritize visit today and follow ANM / Medical Officer escalation guidance.',
        recorded_at: persisted?.updated_at ?? `${operationalDate}T08:00:00`,
        isDevelopmentFixture: false,
      });
    }

    return {
      items,
      isBackendSupported: true,
      note: 'Showing deterministic VIS-2.3 / VIS-5.1 high-risk alerts from local SQLite (persisted locally). Free-text danger-sign escalation also runs locally inside AI Assistant.',
    };
  }

  async updateAlertStatus(params: {
    alert: EscalationAlertItem;
    ashaId: string;
    nextStatus: AlertStatus;
  }): Promise<{ alert_id: string; status: AlertStatus; updated_at: string }> {
    const { db } = await this.getDb();
    const { alert, ashaId, nextStatus } = params;
    const validStatuses: AlertStatus[] = ['open', 'acknowledged', 'referred', 'resolved'];
    if (!validStatuses.includes(nextStatus)) {
      throw new Error(`Unsupported alert status: '${nextStatus}'`);
    }

    const updatedAt = new Date().toISOString();
    await db.transaction(async () => {
      const existing = await db.query<{ status: string }>(
        `SELECT status FROM alert_acknowledgement WHERE alert_id = ?;`,
        [alert.id],
      );
      if (existing.length > 0 && existing[0].status === nextStatus) {
        throw new Error(`Alert ${alert.id} is already marked as '${nextStatus}'.`);
      }

      await db.run(
        `INSERT OR REPLACE INTO alert_acknowledgement (
          alert_id, asha_id, member_id, household_id, status, source_section,
          title, description, severity, trigger_source, recommended_action,
          recorded_at, updated_at, updated_by_asha_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          alert.id,
          ashaId,
          alert.member_id ?? null,
          alert.household_id ?? null,
          nextStatus,
          alert.source_section ?? null,
          alert.title,
          alert.description,
          alert.severity,
          alert.trigger_source,
          alert.recommended_action ?? null,
          alert.recorded_at,
          updatedAt,
          ashaId,
        ],
      );

      if (alert.household_id) {
        await db.run(
          `INSERT INTO care_event (
            event_id, household_id, member_id, event_type, event_payload,
            occurred_at, created_at, actor_id, source_reference, sync_status
          ) VALUES (?, ?, ?, 'ALERT_STATUS_CHANGED', ?, ?, ?, ?, ?, 'pending_sync');`,
          [
            `CE-ALT-${alert.id}-${Date.now()}`,
            alert.household_id,
            alert.member_id ?? null,
            JSON.stringify({ alert_id: alert.id, status: nextStatus, title: alert.title }),
            updatedAt,
            updatedAt,
            ashaId,
            alert.id,
          ],
        );
      }

      await enqueueSyncOperationInTx(db, {
        prefix: 'ALT',
        operationType: 'alert_status_update',
        entityKey: alert.id,
        ashaId,
        createdAt: updatedAt,
        payload: {
          alert_id: alert.id,
          asha_id: ashaId,
          member_id: alert.member_id ?? null,
          household_id: alert.household_id ?? null,
          status: nextStatus,
          source_section: alert.source_section ?? null,
          title: alert.title,
          updated_at: updatedAt,
          updated_by_asha_id: ashaId,
          client_updated_at: updatedAt,
        },
      });
    });

    this.notifyMutations();
    return { alert_id: alert.id, status: nextStatus, updated_at: updatedAt };
  }

  async addFollowupNote(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    noteText: string;
    noteLanguage?: string;
  }): Promise<FollowupNoteOut> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim() || null;
    const noteText = params.noteText.trim();
    const noteLanguage = (params.noteLanguage?.trim() || (/[\u0C00-\u0C7F]/.test(noteText) ? 'te' : 'en'));

    if (!noteText) {
      throw new Error('Follow-up note text must not be empty.');
    }

    const saved = await db.transaction(async () => {
      const hhRows = await db.query<{ household_id: string; asha_id: string }>(
        `SELECT household_id, asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' does not exist in local SQLite.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(`Household '${householdId}' is not assigned to ASHA ${ashaId}.`);
      }

      let memberName: string | null = null;
      if (memberId) {
        const memRows = await db.query<{ member_id: string; household_id: string; name: string }>(
          `SELECT member_id, household_id, name FROM member WHERE member_id = ?;`,
          [memberId],
        );
        if (memRows.length === 0) {
          throw new Error(`Member '${memberId}' does not exist in local SQLite.`);
        }
        if (memRows[0].household_id !== householdId) {
          throw new Error(`Member '${memberId}' does not belong to household ${householdId}.`);
        }
        memberName = memRows[0].name;
      }

      const now = new Date().toISOString();
      const noteId = `FN-${householdId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      await db.run(
        `INSERT INTO followup_note (
          note_id, asha_id, household_id, member_id, note_text, note_language, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [noteId, ashaId, householdId, memberId, noteText, noteLanguage, now, now],
      );

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, 'FOLLOWUP_NOTE_ADDED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          `CE-${noteId}`,
          householdId,
          memberId,
          JSON.stringify({ note_id: noteId, note_text: noteText, note_language: noteLanguage }),
          now,
          now,
          ashaId,
          noteId,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'FN',
        operationType: 'followup_note',
        entityKey: noteId,
        ashaId,
        createdAt: now,
        payload: {
          note_id: noteId,
          asha_id: ashaId,
          household_id: householdId,
          member_id: memberId,
          note_text: noteText,
          note_language: noteLanguage,
          created_at: now,
          updated_at: now,
          client_updated_at: now,
        },
      });

      return {
        note_id: noteId,
        asha_id: ashaId,
        household_id: householdId,
        member_id: memberId,
        member_name: memberName,
        note_text: noteText,
        note_language: noteLanguage,
        created_at: now,
        updated_at: now,
      };
    });

    this.notifyMutations();
    return saved;
  }

  async getFollowupNotes(params: {
    householdId: string;
    memberId?: string;
  }): Promise<FollowupNoteOut[]> {
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim();

    const rows = await db.query<{
      note_id: string;
      asha_id: string;
      household_id: string;
      member_id: string | null;
      member_name: string | null;
      note_text: string;
      note_language: string;
      created_at: string;
      updated_at: string;
    }>(
      memberId
        ? `SELECT fn.*, m.name AS member_name
           FROM followup_note fn
           LEFT JOIN member m ON m.member_id = fn.member_id
           WHERE fn.household_id = ? AND fn.member_id = ?
           ORDER BY fn.created_at DESC;`
        : `SELECT fn.*, m.name AS member_name
           FROM followup_note fn
           LEFT JOIN member m ON m.member_id = fn.member_id
           WHERE fn.household_id = ?
           ORDER BY fn.created_at DESC;`,
      memberId ? [householdId, memberId] : [householdId],
    );

    return rows.map((r) => ({
      note_id: r.note_id,
      asha_id: r.asha_id,
      household_id: r.household_id,
      member_id: r.member_id ?? null,
      member_name: r.member_name ?? null,
      note_text: r.note_text,
      note_language: r.note_language || 'en',
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  }

  async queueReferralSms(params: {
    sourceType: 'ai_escalation' | 'high_risk_alert';
    sourceRefId: string;
    ashaId: string;
    householdId?: string | null;
    memberId?: string | null;
    sectionIds?: string[];
    smsBody: string;
  }): Promise<ReferralSmsOut> {
    const { db } = await this.getDb();
    const sourceType = params.sourceType;
    const sourceRefId = params.sourceRefId.trim();
    const ashaId = params.ashaId.trim() || 'UNASSIGNED';
    const householdId = params.householdId?.trim() || null;
    const memberId = params.memberId?.trim() || null;
    const sectionIds = (params.sectionIds || []).map((s) => s.trim()).filter(Boolean).slice(0, 2);
    const smsBody = params.smsBody.trim().slice(0, MAX_REFERRAL_SMS_CHARS);

    if (!sourceRefId || !smsBody) {
      throw new Error('Referral SMS source reference and body are required.');
    }

    const existing = await db.query<{
      sms_id: string;
      source_type: 'ai_escalation' | 'high_risk_alert';
      source_ref_id: string;
      asha_id: string;
      household_id: string | null;
      member_id: string | null;
      section_ids_json: string;
      sms_body: string;
      status: ReferralSmsStatus;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT * FROM referral_sms_outbox WHERE source_type = ? AND source_ref_id = ? LIMIT 1;`,
      [sourceType, sourceRefId],
    );
    if (existing.length > 0) {
      const row = existing[0];
      return {
        sms_id: row.sms_id,
        source_type: row.source_type,
        source_ref_id: row.source_ref_id,
        asha_id: row.asha_id,
        household_id: row.household_id ?? null,
        member_id: row.member_id ?? null,
        section_ids: safeParseArray(row.section_ids_json),
        sms_body: row.sms_body,
        status: row.status,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    }

    const now = new Date().toISOString();
    const smsId = `SMS-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    await db.run(
      `INSERT INTO referral_sms_outbox (
        sms_id, source_type, source_ref_id, asha_id, household_id, member_id,
        section_ids_json, sms_body, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?);`,
      [
        smsId,
        sourceType,
        sourceRefId,
        ashaId,
        householdId,
        memberId,
        JSON.stringify(sectionIds),
        smsBody,
        now,
        now,
      ],
    );
    this.notifyMutations();

    return {
      sms_id: smsId,
      source_type: sourceType,
      source_ref_id: sourceRefId,
      asha_id: ashaId,
      household_id: householdId,
      member_id: memberId,
      section_ids: sectionIds,
      sms_body: smsBody,
      status: 'queued',
      created_at: now,
      updated_at: now,
    };
  }

  async markReferralSmsDispatched(smsId: string): Promise<void> {
    const { db } = await this.getDb();
    const now = new Date().toISOString();
    await db.run(
      `UPDATE referral_sms_outbox SET status = 'dispatched_sms', updated_at = ? WHERE sms_id = ?;`,
      [now, smsId.trim()],
    );
    this.notifyMutations();
  }

  async listReferralSmsOutbox(ashaId?: string): Promise<ReferralSmsOut[]> {
    const { db } = await this.getDb();
    const aid = ashaId?.trim();
    const rows = await db.query<{
      sms_id: string;
      source_type: 'ai_escalation' | 'high_risk_alert';
      source_ref_id: string;
      asha_id: string;
      household_id: string | null;
      member_id: string | null;
      section_ids_json: string;
      sms_body: string;
      status: ReferralSmsStatus;
      created_at: string;
      updated_at: string;
    }>(
      aid
        ? `SELECT * FROM referral_sms_outbox WHERE asha_id = ? ORDER BY created_at DESC;`
        : `SELECT * FROM referral_sms_outbox ORDER BY created_at DESC;`,
      aid ? [aid] : [],
    );

    return rows.map((r) => ({
      sms_id: r.sms_id,
      source_type: r.source_type,
      source_ref_id: r.source_ref_id,
      asha_id: r.asha_id,
      household_id: r.household_id ?? null,
      member_id: r.member_id ?? null,
      section_ids: safeParseArray(r.section_ids_json),
      sms_body: r.sms_body,
      status: r.status,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));
  }

  // ---- MedShield V2 Phase 1: Follow-up Task & Timeline Engine ----

  async createFollowupTask(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    sourceRecordId?: string | null;
    title?: string;
    dueDate: string;
    reason: string;
  }): Promise<FollowupTaskOut> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim() || null;
    const dueDate = params.dueDate.trim();
    const reason = params.reason.trim();
    const title = (params.title?.trim() || reason).slice(0, 200);
    const sourceRecordId = params.sourceRecordId?.trim() || null;

    if (!reason || parseIsoEpochDay(dueDate) === null) {
      throw new Error('Follow-up task requires non-empty reason and valid YYYY-MM-DD dueDate.');
    }

    const created = await db.transaction(async () => {
      const hhRows = await db.query<{ household_id: string; asha_id: string }>(
        `SELECT household_id, asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' does not exist in local SQLite.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(`Household '${householdId}' is not assigned to ASHA ${ashaId}.`);
      }

      let memberName: string | null = null;
      if (memberId) {
        const memRows = await db.query<{ member_id: string; household_id: string; name: string }>(
          `SELECT member_id, household_id, name FROM member WHERE member_id = ?;`,
          [memberId],
        );
        if (memRows.length === 0) {
          throw new Error(`Member '${memberId}' does not exist in local SQLite.`);
        }
        if (memRows[0].household_id !== householdId) {
          throw new Error(`Member '${memberId}' does not belong to household ${householdId}.`);
        }
        memberName = memRows[0].name;
      }

      if (sourceRecordId) {
        if (sourceRecordId.startsWith('CAND-')) {
          throw new Error(
            `Unverified OCR candidate '${sourceRecordId}' must undergo human verification before creating a follow-up task.`,
          );
        }
        if (sourceRecordId.startsWith('VO-')) {
          const obsRows = await db.query<{
            observation_id: string;
            household_id: string;
            member_id: string | null;
            verification_status: string;
          }>(
            `SELECT observation_id, household_id, member_id, verification_status
             FROM verified_observation
             WHERE observation_id = ?;`,
            [sourceRecordId],
          );
          if (obsRows.length === 0) {
            throw new Error(
              `Verified OCR observation '${sourceRecordId}' does not exist; unverified OCR candidates cannot create operational follow-up tasks.`,
            );
          }
          const obs = obsRows[0];
          if (obs.household_id !== householdId) {
            throw new Error(
              `Verified observation '${sourceRecordId}' belongs to a different household (${obs.household_id}).`,
            );
          }
          if (obs.verification_status !== 'CONFIRMED' && obs.verification_status !== 'CORRECTED') {
            throw new Error(
              `Verified observation '${sourceRecordId}' has status '${obs.verification_status}' and cannot create a follow-up task.`,
            );
          }
          if (memberId && obs.member_id && obs.member_id !== memberId) {
            throw new Error(
              `Verified observation '${sourceRecordId}' is linked to member '${obs.member_id}', not '${memberId}'.`,
            );
          }
        }

        const dup = await db.query<{ task_id: string }>(
          `SELECT task_id FROM followup_task
           WHERE household_id = ? AND source_record_id = ? AND status IN ('PENDING', 'OVERDUE', 'RESCHEDULED')
           LIMIT 1;`,
          [householdId, sourceRecordId],
        );
        if (dup.length > 0) {
          throw new Error(
            `An active follow-up task already exists for source record '${sourceRecordId}' (${dup[0].task_id}).`,
          );
        }
      }

      const now = new Date().toISOString();
      const taskId = `FT-${householdId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await db.run(
        `INSERT INTO followup_task (
          task_id, household_id, member_id, asha_id, source_record_id, title,
          due_date, status, reason, created_at, updated_at, completed_at,
          rescheduled_date, reschedule_reason, actor_id, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, NULL, NULL, NULL, ?, 1);`,
        [taskId, householdId, memberId, ashaId, sourceRecordId, title, dueDate, reason, now, now, ashaId],
      );

      const eventId = `CE-${taskId}-V1`;
      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, 'TASK_CREATED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          eventId,
          householdId,
          memberId,
          JSON.stringify({ task_id: taskId, title, due_date: dueDate, reason }),
          now,
          now,
          ashaId,
          taskId,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'FT',
        operationType: 'followup_task_upsert',
        entityKey: taskId,
        ashaId,
        createdAt: now,
        payload: {
          task_id: taskId,
          household_id: householdId,
          member_id: memberId,
          asha_id: ashaId,
          source_record_id: sourceRecordId,
          title,
          due_date: dueDate,
          status: 'PENDING',
          reason,
          actor_id: ashaId,
          version: 1,
          created_at: now,
          updated_at: now,
          client_updated_at: now,
        },
      });

      return {
        task_id: taskId,
        household_id: householdId,
        member_id: memberId,
        member_name: memberName,
        asha_id: ashaId,
        source_record_id: sourceRecordId,
        title,
        due_date: dueDate,
        status: 'PENDING' as FollowupTaskStatus,
        reason,
        created_at: now,
        updated_at: now,
        completed_at: null,
        rescheduled_date: null,
        reschedule_reason: null,
        actor_id: ashaId,
        version: 1,
      };
    });

    this.notifyMutations();
    return created;
  }

  async detectAndFlagOverdueTasks(
    ashaId: string,
    operationalDateOverride?: string,
  ): Promise<FollowupTaskOut[]> {
    const { db, operationalDate } = await this.getDb();
    const effectiveDate = operationalDateOverride || operationalDate;
    const aid = ashaId.trim();

    const candidates = await db.query<{
      task_id: string;
      household_id: string;
      member_id: string | null;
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
      reschedule_reason: string | null;
      actor_id: string;
      version: number;
    }>(
      `SELECT * FROM followup_task
       WHERE asha_id = ? AND status IN ('PENDING', 'RESCHEDULED') AND due_date < ?;`,
      [aid, effectiveDate],
    );

    if (candidates.length === 0) return [];

    const transitioned: FollowupTaskOut[] = [];
    const now = new Date().toISOString();
    await db.transaction(async () => {
      for (const t of candidates) {
        const nextVersion = Number(t.version) + 1;
        await db.run(
          `UPDATE followup_task
           SET status = 'OVERDUE', updated_at = ?, version = ?
           WHERE task_id = ?;`,
          [now, nextVersion, t.task_id],
        );

        await db.run(
          `INSERT INTO care_event (
            event_id, household_id, member_id, event_type, event_payload,
            occurred_at, created_at, actor_id, source_reference, sync_status
          ) VALUES (?, ?, ?, 'TASK_OVERDUE', ?, ?, ?, ?, ?, 'pending_sync');`,
          [
            `CE-${t.task_id}-V${nextVersion}`,
            t.household_id,
            t.member_id ?? null,
            JSON.stringify({ task_id: t.task_id, due_date: t.due_date, evaluated_date: effectiveDate }),
            now,
            now,
            aid,
            t.task_id,
          ],
        );

        await enqueueSyncOperationInTx(db, {
          prefix: 'FT',
          operationType: 'followup_task_upsert',
          entityKey: t.task_id,
          ashaId: aid,
          createdAt: now,
          payload: {
            task_id: t.task_id,
            household_id: t.household_id,
            member_id: t.member_id ?? null,
            asha_id: aid,
            source_record_id: t.source_record_id ?? null,
            title: t.title,
            due_date: t.due_date,
            status: 'OVERDUE',
            reason: t.reason,
            rescheduled_date: t.rescheduled_date ?? null,
            reschedule_reason: t.reschedule_reason ?? null,
            actor_id: aid,
            version: nextVersion,
            created_at: t.created_at,
            updated_at: now,
            client_updated_at: now,
          },
        });

        transitioned.push({
          ...t,
          status: 'OVERDUE',
          updated_at: now,
          version: nextVersion,
        });
      }
    });

    this.notifyMutations();
    return transitioned;
  }

  async rescheduleFollowupTask(params: {
    taskId: string;
    ashaId: string;
    rescheduledDate: string;
    reason?: string;
  }): Promise<FollowupTaskOut> {
    const { db } = await this.getDb();
    const taskId = params.taskId.trim();
    const ashaId = params.ashaId.trim();
    const rescheduledDate = params.rescheduledDate.trim();
    const reschedReason = params.reason?.trim() || null;

    if (parseIsoEpochDay(rescheduledDate) === null) {
      throw new Error(`Invalid rescheduledDate '${params.rescheduledDate}'; expected YYYY-MM-DD.`);
    }

    const updated = await db.transaction(async () => {
      const rows = await db.query<{
        task_id: string;
        household_id: string;
        member_id: string | null;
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
        reschedule_reason: string | null;
        actor_id: string;
        version: number;
      }>(`SELECT * FROM followup_task WHERE task_id = ?;`, [taskId]);
      if (rows.length === 0) {
        throw new Error(`Unknown follow-up task '${taskId}'.`);
      }
      const cur = rows[0];
      if (cur.asha_id !== ashaId) {
        throw new Error(`Follow-up task '${taskId}' is not assigned to ASHA ${ashaId}.`);
      }
      if (cur.status === 'COMPLETED' || !ALLOWED_TASK_TRANSITIONS[cur.status].includes('RESCHEDULED')) {
        throw new Error(`Invalid task transition: ${cur.status} -> RESCHEDULED.`);
      }

      const now = new Date().toISOString();
      const nextVersion = Number(cur.version) + 1;

      await db.run(
        `UPDATE followup_task
         SET status = 'RESCHEDULED', due_date = ?, rescheduled_date = ?,
             reschedule_reason = ?, updated_at = ?, version = ?
         WHERE task_id = ?;`,
        [rescheduledDate, rescheduledDate, reschedReason ?? cur.reschedule_reason ?? null, now, nextVersion, taskId],
      );

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, 'TASK_RESCHEDULED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          `CE-${taskId}-V${nextVersion}`,
          cur.household_id,
          cur.member_id ?? null,
          JSON.stringify({
            task_id: taskId,
            from_status: cur.status,
            to_status: 'RESCHEDULED',
            previous_due_date: cur.due_date,
            rescheduled_date: rescheduledDate,
            reason: reschedReason,
          }),
          now,
          now,
          ashaId,
          taskId,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'FT',
        operationType: 'followup_task_upsert',
        entityKey: taskId,
        ashaId,
        createdAt: now,
        payload: {
          task_id: taskId,
          household_id: cur.household_id,
          member_id: cur.member_id ?? null,
          asha_id: ashaId,
          source_record_id: cur.source_record_id ?? null,
          title: cur.title,
          due_date: rescheduledDate,
          status: 'RESCHEDULED',
          reason: cur.reason,
          rescheduled_date: rescheduledDate,
          reschedule_reason: reschedReason ?? cur.reschedule_reason ?? null,
          actor_id: ashaId,
          version: nextVersion,
          created_at: cur.created_at,
          updated_at: now,
          client_updated_at: now,
        },
      });

      return {
        ...cur,
        due_date: rescheduledDate,
        rescheduled_date: rescheduledDate,
        reschedule_reason: reschedReason ?? cur.reschedule_reason ?? null,
        status: 'RESCHEDULED' as FollowupTaskStatus,
        updated_at: now,
        version: nextVersion,
      };
    });

    this.notifyMutations();
    return updated;
  }

  async completeFollowupTask(params: {
    taskId: string;
    ashaId: string;
    notes?: string;
  }): Promise<FollowupTaskOut> {
    const { db } = await this.getDb();
    const taskId = params.taskId.trim();
    const ashaId = params.ashaId.trim();
    const completionNote = params.notes?.trim() || null;

    const updated = await db.transaction(async () => {
      const rows = await db.query<{
        task_id: string;
        household_id: string;
        member_id: string | null;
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
        reschedule_reason: string | null;
        actor_id: string;
        version: number;
      }>(`SELECT * FROM followup_task WHERE task_id = ?;`, [taskId]);
      if (rows.length === 0) {
        throw new Error(`Unknown follow-up task '${taskId}'.`);
      }
      const cur = rows[0];
      if (cur.asha_id !== ashaId) {
        throw new Error(`Follow-up task '${taskId}' is not assigned to ASHA ${ashaId}.`);
      }
      if (cur.status === 'COMPLETED' || !ALLOWED_TASK_TRANSITIONS[cur.status].includes('COMPLETED')) {
        throw new Error(`Invalid task transition: ${cur.status} -> COMPLETED.`);
      }

      const now = new Date().toISOString();
      const nextVersion = Number(cur.version) + 1;

      await db.run(
        `UPDATE followup_task
         SET status = 'COMPLETED', completed_at = ?, updated_at = ?, version = ?
         WHERE task_id = ?;`,
        [now, now, nextVersion, taskId],
      );

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, 'TASK_COMPLETED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          `CE-${taskId}-V${nextVersion}`,
          cur.household_id,
          cur.member_id ?? null,
          JSON.stringify({
            task_id: taskId,
            from_status: cur.status,
            to_status: 'COMPLETED',
            notes: completionNote,
          }),
          now,
          now,
          ashaId,
          taskId,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'FT',
        operationType: 'followup_task_upsert',
        entityKey: taskId,
        ashaId,
        createdAt: now,
        payload: {
          task_id: taskId,
          household_id: cur.household_id,
          member_id: cur.member_id ?? null,
          asha_id: ashaId,
          source_record_id: cur.source_record_id ?? null,
          title: cur.title,
          due_date: cur.due_date,
          status: 'COMPLETED',
          reason: cur.reason,
          rescheduled_date: cur.rescheduled_date ?? null,
          reschedule_reason: cur.reschedule_reason ?? null,
          completed_at: now,
          actor_id: ashaId,
          version: nextVersion,
          created_at: cur.created_at,
          updated_at: now,
          client_updated_at: now,
        },
      });

      return {
        ...cur,
        status: 'COMPLETED' as FollowupTaskStatus,
        completed_at: now,
        updated_at: now,
        version: nextVersion,
      };
    });

    this.notifyMutations();
    return updated;
  }

  async getFollowupTasks(params: {
    ashaId: string;
    householdId?: string;
    status?: FollowupTaskStatus;
  }): Promise<FollowupTaskOut[]> {
    const { db } = await this.getDb();
    const aid = params.ashaId.trim();
    const clauses = ['ft.asha_id = ?'];
    const sqlParams: Array<string> = [aid];
    if (params.householdId) {
      clauses.push('ft.household_id = ?');
      sqlParams.push(params.householdId.trim());
    }
    if (params.status) {
      clauses.push('ft.status = ?');
      sqlParams.push(params.status);
    }

    const rows = await db.query<
      FollowupTaskOut & { member_name: string | null }
    >(
      `SELECT ft.*, m.name AS member_name
       FROM followup_task ft
       LEFT JOIN member m ON m.member_id = ft.member_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY ft.due_date ASC, ft.updated_at DESC;`,
      sqlParams,
    );
    return rows.map((r) => ({
      ...r,
      member_id: r.member_id ?? null,
      member_name: r.member_name ?? null,
      source_record_id: r.source_record_id ?? null,
      completed_at: r.completed_at ?? null,
      rescheduled_date: r.rescheduled_date ?? null,
      reschedule_reason: r.reschedule_reason ?? null,
      version: Number(r.version),
    }));
  }

  async recordCareEvent(params: {
    ashaId: string;
    householdId: string;
    memberId?: string | null;
    eventType: string;
    eventPayload: Record<string, unknown>;
    occurredAt?: string;
    sourceReference?: string | null;
  }): Promise<CareEventOut> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim() || null;
    const eventType = params.eventType.trim().toUpperCase();
    const now = new Date().toISOString();
    const occurredAt = params.occurredAt?.trim() || now;
    const eventId = `CE-${householdId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    await db.transaction(async () => {
      const hhRows = await db.query<{ asha_id: string }>(
        `SELECT asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' does not exist in local SQLite.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(`Household '${householdId}' is not assigned to ASHA ${ashaId}.`);
      }

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          eventId,
          householdId,
          memberId,
          eventType,
          sanitizeSyncPayload(params.eventPayload),
          occurredAt,
          now,
          ashaId,
          params.sourceReference ?? null,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'CE',
        operationType: 'care_event_record',
        entityKey: eventId,
        ashaId,
        createdAt: now,
        payload: {
          event_id: eventId,
          household_id: householdId,
          member_id: memberId,
          event_type: eventType,
          event_payload: JSON.parse(sanitizeSyncPayload(params.eventPayload)) as Record<string, unknown>,
          occurred_at: occurredAt,
          created_at: now,
          actor_id: ashaId,
          source_reference: params.sourceReference ?? null,
        },
      });
    });

    this.notifyMutations();
    return {
      event_id: eventId,
      household_id: householdId,
      member_id: memberId,
      event_type: eventType,
      event_payload: JSON.parse(sanitizeSyncPayload(params.eventPayload)) as Record<string, unknown>,
      occurred_at: occurredAt,
      created_at: now,
      actor_id: ashaId,
      source_reference: params.sourceReference ?? null,
      sync_status: 'pending_sync',
    };
  }

  async getHouseholdTimeline(householdId: string): Promise<TimelineEntryOut[]> {
    return this.buildTimeline(householdId.trim(), undefined);
  }

  async getMemberTimeline(memberId: string): Promise<TimelineEntryOut[]> {
    const { db } = await this.getDb();
    const mid = memberId.trim();
    const memRows = await db.query<{ household_id: string }>(
      `SELECT household_id FROM member WHERE member_id = ?;`,
      [mid],
    );
    if (memRows.length === 0) {
      throw new Error(`Unknown member_id: '${memberId}'`);
    }
    return this.buildTimeline(memRows[0].household_id, mid);
  }

  private async buildTimeline(householdId: string, memberId?: string): Promise<TimelineEntryOut[]> {
    const { db } = await this.getDb();
    const entries: TimelineEntryOut[] = [];

    const memberRows = await db.query<{
      member_id: string;
      name: string;
      asha_id: string;
      lmp_date: string | null;
      td_doses_json: string;
      child_vaccines_json: string;
      last_muac_date: string | null;
      last_bp_check_date: string | null;
      last_sugar_check_date: string | null;
    }>(
      memberId
        ? `SELECT member_id, name, asha_id, lmp_date, td_doses_json, child_vaccines_json,
                  last_muac_date, last_bp_check_date, last_sugar_check_date
           FROM member WHERE household_id = ? AND member_id = ?;`
        : `SELECT member_id, name, asha_id, lmp_date, td_doses_json, child_vaccines_json,
                  last_muac_date, last_bp_check_date, last_sugar_check_date
           FROM member WHERE household_id = ?;`,
      memberId ? [householdId, memberId] : [householdId],
    );

    for (const m of memberRows) {
      if (m.lmp_date) {
        entries.push({
          id: `REG-${m.member_id}-LMP`,
          source_kind: 'register_milestone',
          event_type: 'PREGNANCY_LMP',
          title: `LMP recorded (${m.name})`,
          occurred_at: `${m.lmp_date}T00:00:00Z`,
          household_id: householdId,
          member_id: m.member_id,
          actor_id: m.asha_id,
          sync_status: 'synced',
          source_reference: m.member_id,
          details: { date: m.lmp_date },
        });
      }
      const td = safeParseRecord(m.td_doses_json);
      for (const [code, dt] of Object.entries(td)) {
        if (dt) {
          entries.push({
            id: `REG-${m.member_id}-TD-${code}`,
            source_kind: 'register_milestone',
            event_type: 'TD_DOSE_RECORDED',
            title: `${code} administered (${m.name})`,
            occurred_at: `${dt}T00:00:00Z`,
            household_id: householdId,
            member_id: m.member_id,
            actor_id: m.asha_id,
            sync_status: 'synced',
            source_reference: `${m.member_id}::${code}`,
            details: { code, date: dt },
          });
        }
      }
      const vax = safeParseRecord(m.child_vaccines_json);
      for (const [code, dt] of Object.entries(vax)) {
        if (dt) {
          entries.push({
            id: `REG-${m.member_id}-VAX-${code}`,
            source_kind: 'register_milestone',
            event_type: 'VACCINE_RECORDED',
            title: `${code} given (${m.name})`,
            occurred_at: `${dt}T00:00:00Z`,
            household_id: householdId,
            member_id: m.member_id,
            actor_id: m.asha_id,
            sync_status: 'synced',
            source_reference: `${m.member_id}::${code}`,
            details: { code, date: dt },
          });
        }
      }
    }

    const eventRows = await db.query<{
      event_id: string;
      household_id: string;
      member_id: string | null;
      event_type: string;
      event_payload: string;
      occurred_at: string;
      actor_id: string;
      source_reference: string | null;
      sync_status: CareEventSyncStatus;
    }>(
      memberId
        ? `SELECT * FROM care_event WHERE household_id = ? AND member_id = ? ORDER BY occurred_at DESC;`
        : `SELECT * FROM care_event WHERE household_id = ? ORDER BY occurred_at DESC;`,
      memberId ? [householdId, memberId] : [householdId],
    );

    for (const ev of eventRows) {
      const payload = safeParseUnknownObj(ev.event_payload);
      entries.push({
        id: ev.event_id,
        source_kind: 'care_event',
        event_type: ev.event_type,
        title: formatCrossFeatureCareEventTitle(ev.event_type, payload),
        occurred_at: ev.occurred_at,
        household_id: ev.household_id,
        member_id: ev.member_id ?? null,
        actor_id: ev.actor_id,
        sync_status: ev.sync_status,
        source_reference: ev.source_reference ?? null,
        details: payload,
      });
    }

    entries.sort((a, b) => (a.occurred_at > b.occurred_at ? -1 : a.occurred_at < b.occurred_at ? 1 : 0));
    return entries;
  }

  // ---- MedShield V2 Phase 3: Document Scanning, OCR & Human Verification ----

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
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim() || null;
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    const record = await db.transaction(async () => {
      const hhRows = await db.query<{ household_id: string; asha_id: string }>(
        `SELECT household_id, asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' does not exist in local SQLite.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(`Household '${householdId}' is not assigned to ASHA ${ashaId}.`);
      }
      if (memberId) {
        const memRows = await db.query<{ member_id: string; household_id: string }>(
          `SELECT member_id, household_id FROM member WHERE member_id = ?;`,
          [memberId],
        );
        if (memRows.length === 0 || memRows[0].household_id !== householdId) {
          throw new Error(`Member '${memberId}' does not belong to household '${householdId}'.`);
        }
      }

      const qualityWarningsJson = JSON.stringify(params.qualityWarnings ?? []);
      await db.run(
        `INSERT INTO scanned_document (
          document_id, household_id, member_id, asha_id, image_rel_path, image_sha256,
          image_width, image_height, quality_warnings_json, language_mode,
          detected_script, ocr_engine, processing_status, raw_ocr_text, ocr_confidence_mean,
          ocr_latency_ms, candidate_fields_json, error_message, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'captured', NULL, NULL, NULL, '[]', NULL, ?, ?, NULL);`,
        [
          params.documentId,
          householdId,
          memberId,
          ashaId,
          params.imageRelPath,
          params.imageSha256,
          params.imageWidth,
          params.imageHeight,
          qualityWarningsJson,
          params.languageMode,
          now,
          now,
        ],
      );

      await db.run(
        `INSERT INTO document_audit_log (
          audit_id, document_id, household_id, member_id, actor_id, action,
          field_key, previous_value, new_value, ocr_confidence, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, 'CAPTURED', NULL, NULL, ?, NULL, ?, ?);`,
        [
          `DAL-${params.documentId}-CAP-${Date.now().toString(36)}`,
          params.documentId,
          householdId,
          memberId,
          ashaId,
          params.imageRelPath,
          params.qualityWarnings.length > 0
            ? `Quality warnings: ${params.qualityWarnings.join('; ')}`
            : 'Document image stored privately without modification.',
          now,
        ],
      );

      return {
        document_id: params.documentId,
        household_id: householdId,
        member_id: memberId,
        asha_id: ashaId,
        image_rel_path: params.imageRelPath,
        image_sha256: params.imageSha256,
        image_width: params.imageWidth,
        image_height: params.imageHeight,
        quality_warnings_json: qualityWarningsJson,
        language_mode: params.languageMode,
        detected_script: null,
        ocr_engine: null,
        processing_status: 'captured' as DocumentProcessingStatus,
        raw_ocr_text: null,
        ocr_confidence_mean: null,
        ocr_latency_ms: null,
        candidate_fields_json: '[]',
        error_message: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
    });

    this.notifyMutations();
    return record;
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
    const { db } = await this.getDb();
    const now = new Date().toISOString();

    const updated = await db.transaction(async () => {
      const existing = await db.query<ScannedDocumentOut>(
        `SELECT * FROM scanned_document WHERE document_id = ?;`,
        [params.documentId],
      );
      if (existing.length === 0) {
        throw new Error(`Scanned document '${params.documentId}' not found.`);
      }
      const doc = existing[0];
      if (doc.asha_id !== params.ashaId.trim()) {
        throw new Error(`Document '${params.documentId}' is not assigned to ASHA ${params.ashaId}.`);
      }

      // Guardrail: every extracted candidate must persist strictly starting UNVERIFIED
      const normalizedCandidates: OcrCandidateField[] = (params.candidateFields ?? []).map((f) => ({
        ...f,
        verification_status: 'UNVERIFIED',
      }));
      const candidatesJson = JSON.stringify(normalizedCandidates);

      await db.run(
        `UPDATE scanned_document
         SET language_mode = ?,
             detected_script = ?,
             ocr_engine = ?,
             processing_status = ?,
             raw_ocr_text = ?,
             ocr_confidence_mean = ?,
             ocr_latency_ms = ?,
             candidate_fields_json = ?,
             error_message = ?,
             updated_at = ?
         WHERE document_id = ?;`,
        [
          params.languageMode,
          params.detectedScript,
          params.ocrEngine,
          params.processingStatus,
          params.rawOcrText,
          params.ocrConfidenceMean,
          params.ocrLatencyMs,
          candidatesJson,
          params.errorMessage ?? null,
          now,
          params.documentId,
        ],
      );

      await db.run(
        `INSERT INTO document_audit_log (
          audit_id, document_id, household_id, member_id, actor_id, action,
          field_key, previous_value, new_value, ocr_confidence, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, 'OCR_RUN', NULL, NULL, ?, ?, ?, ?);`,
        [
          `DAL-${params.documentId}-OCR-${Date.now().toString(36)}`,
          params.documentId,
          doc.household_id,
          doc.member_id ?? null,
          params.ashaId.trim(),
          `${params.processingStatus} (${normalizedCandidates.length} unverified candidate fields)`,
          params.ocrConfidenceMean,
          params.errorMessage
            ? `OCR failed: ${params.errorMessage}`
            : `Engine=${params.ocrEngine ?? 'unknown'}, script=${params.detectedScript ?? 'unknown'}`,
          now,
        ],
      );

      const refreshed = await db.query<ScannedDocumentOut>(
        `SELECT * FROM scanned_document WHERE document_id = ?;`,
        [params.documentId],
      );
      return refreshed[0];
    });

    this.notifyMutations();
    return updated;
  }

  /**
   * Explicitly verifies or corrects human-reviewed candidate fields from an OCR document.
   * Rules enforced:
   * - Only authorized ASHA assigned to the household may verify.
   * - Never overwrites base `member` clinical columns automatically.
   * - Writes to `verified_observation`, `document_audit_log`, `care_event`, and `sync_queue`
   *   atomically in a single transaction.
   */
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
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    if (!params.decisions || params.decisions.length === 0) {
      throw new Error('At least one human verification decision is required.');
    }

    const result = await db.transaction(async () => {
      const existing = await db.query<ScannedDocumentOut>(
        `SELECT * FROM scanned_document WHERE document_id = ?;`,
        [params.documentId],
      );
      if (existing.length === 0) {
        throw new Error(`Scanned document '${params.documentId}' not found.`);
      }
      const doc = existing[0];
      if (doc.asha_id !== ashaId) {
        throw new Error(`Document '${params.documentId}' is not assigned to ASHA ${ashaId}.`);
      }
      if (doc.processing_status === 'deleted') {
        throw new Error(`Cannot verify deleted document '${params.documentId}'.`);
      }

      let candidates: OcrCandidateField[] = [];
      try {
        const parsed = JSON.parse(doc.candidate_fields_json);
        if (Array.isArray(parsed)) {
          candidates = parsed as OcrCandidateField[];
        }
      } catch {
        candidates = [];
      }

      const candidateById = new Map(candidates.map((c) => [c.field_id, c]));
      const savedObservations: VerifiedObservationOut[] = [];

      for (const d of params.decisions) {
        const cand = candidateById.get(d.field_id);
        if (!cand) {
          throw new Error(`Candidate field '${d.field_id}' not found on document '${params.documentId}'.`);
        }

        const trimmedValue = d.verified_value.trim();
        if ((d.decision === 'CONFIRMED' || d.decision === 'CORRECTED') && !trimmedValue) {
          throw new Error(`Verified value cannot be empty for '${cand.field_label}'.`);
        }

        cand.verification_status = d.decision;
        cand.edited_value = trimmedValue;

        if (d.decision === 'CONFIRMED' || d.decision === 'CORRECTED') {
          const obsId = `VO-${params.documentId}-${cand.field_key}-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 5)}`;

          await db.run(
            `INSERT INTO verified_observation (
              observation_id, document_id, household_id, member_id, asha_id,
              field_key, field_label, extracted_raw_value, verified_value, unit,
              verification_status, ocr_confidence, source_line_ref, verified_by,
              verified_at, sync_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_sync');`,
            [
              obsId,
              params.documentId,
              doc.household_id,
              doc.member_id ?? null,
              ashaId,
              cand.field_key,
              cand.field_label,
              cand.extracted_value,
              trimmedValue,
              cand.unit ?? null,
              d.decision,
              cand.ocr_confidence ?? null,
              cand.line_ref ?? null,
              ashaId,
              now,
            ],
          );

          const obsRecord: VerifiedObservationOut = {
            observation_id: obsId,
            document_id: params.documentId,
            household_id: doc.household_id,
            member_id: doc.member_id ?? null,
            asha_id: ashaId,
            field_key: cand.field_key,
            field_label: cand.field_label,
            extracted_raw_value: cand.extracted_value,
            verified_value: trimmedValue,
            unit: cand.unit ?? null,
            verification_status: d.decision,
            ocr_confidence: cand.ocr_confidence ?? null,
            source_line_ref: cand.line_ref ?? null,
            verified_by: ashaId,
            verified_at: now,
            sync_status: 'pending_sync',
          };
          savedObservations.push(obsRecord);

          await db.run(
            `INSERT INTO care_event (
              event_id, household_id, member_id, event_type, event_payload,
              occurred_at, created_at, actor_id, source_reference, sync_status
            ) VALUES (?, ?, ?, 'DOCUMENT_OBSERVATION_VERIFIED', ?, ?, ?, ?, ?, 'pending_sync');`,
            [
              `CE-${obsId}`,
              doc.household_id,
              doc.member_id ?? null,
              JSON.stringify({
                observation_id: obsId,
                document_id: params.documentId,
                field_key: cand.field_key,
                field_label: cand.field_label,
                verified_value: trimmedValue,
                unit: cand.unit ?? null,
                verification_status: d.decision,
              }),
              now,
              now,
              ashaId,
              params.documentId,
            ],
          );

          await enqueueSyncOperationInTx(db, {
            prefix: 'DOC',
            operationType: 'document_verification_audit',
            entityKey: obsId,
            ashaId,
            createdAt: now,
            payload: {
              observation_id: obsId,
              document_id: params.documentId,
              household_id: doc.household_id,
              member_id: doc.member_id ?? null,
              asha_id: ashaId,
              image_sha256: doc.image_sha256,
              field_key: cand.field_key,
              field_label: cand.field_label,
              extracted_raw_value: cand.extracted_value,
              verified_value: trimmedValue,
              unit: cand.unit ?? null,
              verification_status: d.decision,
              ocr_confidence: cand.ocr_confidence ?? null,
              source_line_ref: cand.line_ref ?? null,
              verified_by: ashaId,
              verified_at: now,
              client_updated_at: now,
            },
          });
        }

        await db.run(
          `INSERT INTO document_audit_log (
            audit_id, document_id, household_id, member_id, actor_id, action,
            field_key, previous_value, new_value, ocr_confidence, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            `DAL-${params.documentId}-${d.decision}-${Date.now().toString(36)}-${Math.random()
              .toString(36)
              .slice(2, 5)}`,
            params.documentId,
            doc.household_id,
            doc.member_id ?? null,
            ashaId,
            d.decision,
            cand.field_key,
            cand.extracted_value,
            d.decision === 'REJECTED' ? null : trimmedValue,
            cand.ocr_confidence ?? null,
            d.notes ?? null,
            now,
          ],
        );
      }

      const anyUnverified = candidates.some((c) => c.verification_status === 'UNVERIFIED');
      const allRejected =
        candidates.length > 0 && candidates.every((c) => c.verification_status === 'REJECTED');
      const nextStatus: DocumentProcessingStatus = allRejected
        ? 'rejected'
        : anyUnverified
          ? 'partially_verified'
          : 'verified';

      await db.run(
        `UPDATE scanned_document
         SET candidate_fields_json = ?,
             processing_status = ?,
             updated_at = ?
         WHERE document_id = ?;`,
        [JSON.stringify(candidates), nextStatus, now, params.documentId],
      );

      const refreshed = await db.query<ScannedDocumentOut>(
        `SELECT * FROM scanned_document WHERE document_id = ?;`,
        [params.documentId],
      );
      return {
        document: refreshed[0],
        savedObservations,
      };
    });

    this.notifyMutations();
    return result;
  }

  /**
   * Safely marks a scanned document as deleted while preserving historical audit logs
   * and any previously verified observations separately in SQLite.
   */
  async deleteScannedDocumentRecord(params: {
    documentId: string;
    ashaId: string;
    reason?: string;
  }): Promise<{ deleted: boolean; imageRelPath: string }> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    const out = await db.transaction(async () => {
      const existing = await db.query<ScannedDocumentOut>(
        `SELECT * FROM scanned_document WHERE document_id = ?;`,
        [params.documentId],
      );
      if (existing.length === 0) {
        throw new Error(`Scanned document '${params.documentId}' not found.`);
      }
      const doc = existing[0];
      if (doc.asha_id !== ashaId) {
        throw new Error(`Document '${params.documentId}' is not assigned to ASHA ${ashaId}.`);
      }

      await db.run(
        `UPDATE scanned_document
         SET processing_status = 'deleted',
             deleted_at = ?,
             updated_at = ?
         WHERE document_id = ?;`,
        [now, now, params.documentId],
      );

      await db.run(
        `INSERT INTO document_audit_log (
          audit_id, document_id, household_id, member_id, actor_id, action,
          field_key, previous_value, new_value, ocr_confidence, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, 'DELETED', NULL, ?, 'deleted', NULL, ?, ?);`,
        [
          `DAL-${params.documentId}-DEL-${Date.now().toString(36)}`,
          params.documentId,
          doc.household_id,
          doc.member_id ?? null,
          ashaId,
          doc.processing_status,
          params.reason ?? 'Document deleted by ASHA worker; verified observations & audit log retained.',
          now,
        ],
      );

      return { deleted: true, imageRelPath: doc.image_rel_path };
    });

    this.notifyMutations();
    return out;
  }

  async getScannedDocuments(params: {
    householdId: string;
    memberId?: string;
    includeDeleted?: boolean;
  }): Promise<ScannedDocumentOut[]> {
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim();
    const clauses = ['household_id = ?'];
    const args: (string | number | null)[] = [householdId];

    if (memberId) {
      clauses.push('member_id = ?');
      args.push(memberId);
    }
    if (!params.includeDeleted) {
      clauses.push("processing_status != 'deleted'");
    }

    return await db.query<ScannedDocumentOut>(
      `SELECT * FROM scanned_document WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC;`,
      args,
    );
  }

  async getVerifiedObservations(params: {
    householdId: string;
    memberId?: string;
  }): Promise<VerifiedObservationOut[]> {
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const memberId = params.memberId?.trim();
    if (memberId) {
      return await db.query<VerifiedObservationOut>(
        `SELECT * FROM verified_observation WHERE household_id = ? AND member_id = ? ORDER BY verified_at DESC;`,
        [householdId, memberId],
      );
    }
    return await db.query<VerifiedObservationOut>(
      `SELECT * FROM verified_observation WHERE household_id = ? ORDER BY verified_at DESC;`,
      [householdId],
    );
  }

  async getDocumentAuditLog(params: {
    documentId: string;
  }): Promise<DocumentAuditLogOut[]> {
    const { db } = await this.getDb();
    return await db.query<DocumentAuditLogOut>(
      `SELECT * FROM document_audit_log WHERE document_id = ? ORDER BY created_at DESC;`,
      [params.documentId],
    );
  }

  // ---- MedShield V2 Phase 4: Offline Geographic Household Planning --------

  async getHouseholdLocations(params?: {
    ashaId?: string;
    village?: string;
  }): Promise<HouseholdLocationOut[]> {
    const { db } = await this.getDb();
    const clauses: string[] = [];
    const args: (string | number | null)[] = [];
    if (params?.ashaId?.trim()) {
      clauses.push('h.asha_id = ?');
      args.push(params.ashaId.trim());
    }
    if (params?.village?.trim()) {
      clauses.push('h.village = ?');
      args.push(params.village.trim());
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = await db.query<{
      household_id: string;
      house_no: string;
      head_name: string;
      village: string;
      asha_id: string;
      due_items_count: number | null;
      highest_priority: number | null;
      open_followup_tasks_count: number | null;
      verified_observations_count: number | null;
      latitude: number | null;
      longitude: number | null;
      accuracy_m: number | null;
      captured_at: string | null;
      capture_source: LocationCaptureSource | null;
      verification_status: LocationVerificationStatus | null;
      captured_by: string | null;
      verified_by: string | null;
      verified_at: string | null;
      device_ref: string | null;
      correction_reason: string | null;
      version: number | null;
      updated_at: string | null;
      sync_status: CareEventSyncStatus | null;
    }>(
      `SELECT
         h.household_id, h.house_no, h.head_name, h.village, h.asha_id,
         COUNT(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN 1 END) AS due_items_count,
         MIN(CASE WHEN v.visit_key IS NOT NULL AND vc.visit_key IS NULL THEN v.priority END) AS highest_priority,
         (SELECT COUNT(*) FROM followup_task ft
          WHERE ft.household_id = h.household_id AND ft.status IN ('PENDING', 'OVERDUE', 'RESCHEDULED')) AS open_followup_tasks_count,
         (SELECT COUNT(*) FROM verified_observation vo
          WHERE vo.household_id = h.household_id AND vo.verification_status IN ('CONFIRMED', 'CORRECTED')) AS verified_observations_count,
         hl.latitude, hl.longitude, hl.accuracy_m, hl.captured_at, hl.capture_source,
         hl.verification_status, hl.captured_by, hl.verified_by, hl.verified_at,
         hl.device_ref, hl.correction_reason, hl.version, hl.updated_at, hl.sync_status
       FROM household h
       LEFT JOIN visit v ON v.household_id = h.household_id
       LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
       LEFT JOIN household_location hl ON hl.household_id = h.household_id
       ${whereSql}
       GROUP BY h.household_id
       ORDER BY h.household_id ASC;`,
      args,
    );

    return rows.map((r) => ({
      household_id: r.household_id,
      house_no: r.house_no,
      head_name: r.head_name,
      village: r.village,
      asha_id: r.asha_id,
      highest_priority: r.highest_priority !== null ? (Number(r.highest_priority) as VisitPriority) : null,
      due_items_count: Number(r.due_items_count ?? 0),
      open_followup_tasks_count: Number(r.open_followup_tasks_count ?? 0),
      verified_observations_count: Number(r.verified_observations_count ?? 0),
      latitude: r.latitude !== null && r.latitude !== undefined ? Number(r.latitude) : null,
      longitude: r.longitude !== null && r.longitude !== undefined ? Number(r.longitude) : null,
      accuracy_m: r.accuracy_m !== null && r.accuracy_m !== undefined ? Number(r.accuracy_m) : null,
      captured_at: r.captured_at ?? null,
      capture_source: r.capture_source ?? null,
      verification_status: (r.verification_status ?? 'LOCATION_MISSING') as LocationVerificationStatus,
      captured_by: r.captured_by ?? null,
      verified_by: r.verified_by ?? null,
      verified_at: r.verified_at ?? null,
      device_ref: r.device_ref ?? null,
      correction_reason: r.correction_reason ?? null,
      version: Number(r.version ?? 1),
      updated_at: r.updated_at ?? null,
      sync_status: (r.sync_status ?? 'local_only') as CareEventSyncStatus,
    }));
  }

  async getHouseholdLocation(householdId: string): Promise<HouseholdLocationOut> {
    const all = await this.getHouseholdLocations({});
    const found = all.find((h) => h.household_id === householdId.trim());
    if (!found) {
      throw new Error(`Household '${householdId}' not found.`);
    }
    return found;
  }

  async getHouseholdLocationAudit(householdId: string): Promise<HouseholdLocationAuditOut[]> {
    const { db } = await this.getDb();
    return await db.query<HouseholdLocationAuditOut>(
      `SELECT * FROM household_location_audit WHERE household_id = ? ORDER BY created_at DESC;`,
      [householdId.trim()],
    );
  }

  /**
   * Captures or corrects household GPS coordinates transactionally.
   * - Never fabricates coordinates.
   * - Manual correction requires explicit authorization (assigned ASHA) + reason and
   *   starts/transitions cleanly through UNVERIFIED -> VERIFIED only when verified.
   */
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
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const ashaId = params.ashaId.trim();

    const check = validateCoordinates({
      latitude: params.latitude,
      longitude: params.longitude,
      accuracy_m: params.accuracyM,
    });
    if (!check.valid) {
      throw new Error(check.reason ?? 'Invalid GPS coordinates.');
    }
    if (
      params.captureSource === 'manual_correction' &&
      (!params.correctionReason || params.correctionReason.trim().length < 3)
    ) {
      throw new Error('Authorized manual coordinate correction requires a clear reason.');
    }

    const lat = Math.round(params.latitude * 1e6) / 1e6;
    const lng = Math.round(params.longitude * 1e6) / 1e6;
    const acc = params.accuracyM !== null ? Math.round(params.accuracyM * 10) / 10 : null;
    const now = new Date().toISOString();

    await db.transaction(async () => {
      const hhRows = await db.query<{ household_id: string; asha_id: string }>(
        `SELECT household_id, asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' does not exist in local SQLite.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(
          `Authorization denied: household '${householdId}' is not assigned to ${ashaId}.`,
        );
      }

      const prevRows = await db.query<HouseholdLocationOut>(
        `SELECT * FROM household_location WHERE household_id = ?;`,
        [householdId],
      );
      const prev = prevRows[0] ?? null;
      const nextVersion = prev ? Number(prev.version) + 1 : 1;
      const verified = Boolean(params.verifyImmediately);
      const nextStatus: LocationVerificationStatus = verified ? 'VERIFIED' : 'UNVERIFIED';
      const verifiedBy = verified ? ashaId : null;
      const verifiedAt = verified ? now : null;
      const deviceRef = params.deviceRef?.trim() || 'android-app';
      const corrReason = params.correctionReason?.trim() || null;

      await db.run(
        `INSERT OR REPLACE INTO household_location (
          household_id, latitude, longitude, accuracy_m, captured_at, capture_source,
          verification_status, captured_by, verified_by, verified_at, device_ref,
          correction_reason, version, updated_at, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          householdId,
          lat,
          lng,
          acc,
          now,
          params.captureSource,
          nextStatus,
          ashaId,
          verifiedBy,
          verifiedAt,
          deviceRef,
          corrReason,
          nextVersion,
          now,
        ],
      );

      const action: HouseholdLocationAuditOut['action'] =
        params.captureSource === 'manual_correction'
          ? 'MANUAL_CORRECTION'
          : params.captureSource === 'manual_entry'
            ? 'MANUAL_ENTRY'
            : 'CAPTURED_GPS';

      await db.run(
        `INSERT INTO household_location_audit (
          audit_id, household_id, actor_id, action, previous_json, new_json, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          `HLA-${householdId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          householdId,
          ashaId,
          action,
          prev
            ? JSON.stringify({
                latitude: prev.latitude,
                longitude: prev.longitude,
                verification_status: prev.verification_status,
                version: prev.version,
              })
            : null,
          JSON.stringify({
            latitude: lat,
            longitude: lng,
            accuracy_m: acc,
            verification_status: nextStatus,
            version: nextVersion,
          }),
          corrReason,
          now,
        ],
      );

      if (verified) {
        await db.run(
          `INSERT INTO household_location_audit (
            audit_id, household_id, actor_id, action, previous_json, new_json, reason, created_at
          ) VALUES (?, ?, ?, 'VERIFIED', NULL, ?, ?, ?);`,
          [
            `HLA-${householdId}-VER-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            householdId,
            ashaId,
            JSON.stringify({ verification_status: 'VERIFIED', version: nextVersion }),
            corrReason ?? 'Explicitly verified by assigned ASHA.',
            now,
          ],
        );
      }

      await db.run(
        `INSERT INTO care_event (
          event_id, household_id, member_id, event_type, event_payload,
          occurred_at, created_at, actor_id, source_reference, sync_status
        ) VALUES (?, ?, NULL, 'HOUSEHOLD_LOCATION_UPDATED', ?, ?, ?, ?, ?, 'pending_sync');`,
        [
          `CE-LOC-${householdId}-${Date.now().toString(36)}`,
          householdId,
          JSON.stringify({
            verification_status: nextStatus,
            capture_source: params.captureSource,
            accuracy_m: acc,
            version: nextVersion,
          }),
          now,
          now,
          ashaId,
          householdId,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'LOC',
        operationType: 'household_location_upsert',
        entityKey: householdId,
        ashaId,
        createdAt: now,
        payload: {
          household_id: householdId,
          asha_id: ashaId,
          latitude: lat,
          longitude: lng,
          accuracy_m: acc,
          captured_at: now,
          capture_source: params.captureSource,
          verification_status: nextStatus,
          captured_by: ashaId,
          verified_by: verifiedBy,
          verified_at: verifiedAt,
          device_ref: deviceRef,
          correction_reason: corrReason,
          version: nextVersion,
          updated_at: now,
          client_updated_at: now,
        },
      });
    });

    this.notifyMutations();
    return await this.getHouseholdLocation(householdId);
  }

  async verifyHouseholdLocation(params: {
    householdId: string;
    ashaId: string;
    decision: 'VERIFIED' | 'REJECTED';
    reason?: string | null;
  }): Promise<HouseholdLocationOut> {
    const { db } = await this.getDb();
    const householdId = params.householdId.trim();
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    await db.transaction(async () => {
      const hhRows = await db.query<{ asha_id: string }>(
        `SELECT asha_id FROM household WHERE household_id = ?;`,
        [householdId],
      );
      if (hhRows.length === 0) {
        throw new Error(`Household '${householdId}' not found.`);
      }
      if (hhRows[0].asha_id !== ashaId) {
        throw new Error(`Authorization denied: household '${householdId}' is not assigned to ${ashaId}.`);
      }

      const prevRows = await db.query<HouseholdLocationOut>(
        `SELECT * FROM household_location WHERE household_id = ?;`,
        [householdId],
      );
      const prev = prevRows[0];
      if (!prev || prev.latitude === null || prev.longitude === null) {
        throw new Error('Cannot verify coordinates before GPS location is captured.');
      }

      const nextVersion = Number(prev.version) + 1;
      const nextStatus: LocationVerificationStatus =
        params.decision === 'VERIFIED' ? 'VERIFIED' : 'LOCATION_MISSING';
      const nextLat = params.decision === 'REJECTED' ? null : prev.latitude;
      const nextLng = params.decision === 'REJECTED' ? null : prev.longitude;

      await db.run(
        `UPDATE household_location
         SET latitude = ?, longitude = ?, verification_status = ?,
             verified_by = ?, verified_at = ?, correction_reason = ?,
             version = ?, updated_at = ?, sync_status = 'pending_sync'
         WHERE household_id = ?;`,
        [
          nextLat,
          nextLng,
          nextStatus,
          params.decision === 'VERIFIED' ? ashaId : null,
          params.decision === 'VERIFIED' ? now : null,
          params.reason?.trim() || prev.correction_reason || null,
          nextVersion,
          now,
          householdId,
        ],
      );

      await db.run(
        `INSERT INTO household_location_audit (
          audit_id, household_id, actor_id, action, previous_json, new_json, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          `HLA-${householdId}-${params.decision}-${Date.now().toString(36)}`,
          householdId,
          ashaId,
          params.decision === 'VERIFIED' ? 'VERIFIED' : 'REJECTED',
          JSON.stringify({ verification_status: prev.verification_status, version: prev.version }),
          JSON.stringify({ verification_status: nextStatus, version: nextVersion }),
          params.reason?.trim() || null,
          now,
        ],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'LOC',
        operationType: 'household_location_upsert',
        entityKey: householdId,
        ashaId,
        createdAt: now,
        payload: {
          household_id: householdId,
          asha_id: ashaId,
          latitude: nextLat,
          longitude: nextLng,
          accuracy_m: prev.accuracy_m,
          captured_at: prev.captured_at,
          capture_source: prev.capture_source,
          verification_status: nextStatus,
          captured_by: prev.captured_by,
          verified_by: params.decision === 'VERIFIED' ? ashaId : null,
          verified_at: params.decision === 'VERIFIED' ? now : null,
          device_ref: prev.device_ref,
          correction_reason: params.reason?.trim() || prev.correction_reason || null,
          version: nextVersion,
          updated_at: now,
          client_updated_at: now,
        },
      });
    });

    this.notifyMutations();
    return await this.getHouseholdLocation(householdId);
  }

  async generateAndSaveGeoGroups(params: {
    ashaId: string;
    radiusKm: number;
  }): Promise<{ groups: GeoGroupOut[]; excludedHouseholdIds: string[] }> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const locations = await this.getHouseholdLocations({ ashaId });
    const { clusters, unverifiedOrMissingIds } = clusterVerifiedHouseholds(
      locations,
      params.radiusKm,
    );
    const now = new Date().toISOString();

    await db.transaction(async () => {
      // Remove previous auto-generated (non-manual) groups cleanly before recreating
      await db.run(
        `DELETE FROM geo_group_member WHERE group_id IN (SELECT group_id FROM geo_group WHERE asha_id = ? AND is_manual = 0);`,
        [ashaId],
      );
      await db.run(`DELETE FROM geo_group WHERE asha_id = ? AND is_manual = 0;`, [ashaId]);

      for (const c of clusters) {
        const groupId = `GG-${ashaId}-AUTO-${c.cluster_index}-${Date.now().toString(36)}`;
        await db.run(
          `INSERT INTO geo_group (
            group_id, asha_id, name, radius_km, is_manual, centroid_lat, centroid_lng,
            version, created_at, updated_at, sync_status
          ) VALUES (?, ?, ?, ?, 0, ?, ?, 1, ?, ?, 'pending_sync');`,
          [groupId, ashaId, c.suggested_name, params.radiusKm, c.centroid_lat, c.centroid_lng, now, now],
        );

        for (const hhId of c.household_ids) {
          await db.run(
            `INSERT INTO geo_group_member (group_id, household_id, assigned_by, is_manual_override, assigned_at)
             VALUES (?, ?, ?, 0, ?);`,
            [groupId, hhId, ashaId, now],
          );
        }

        await enqueueSyncOperationInTx(db, {
          prefix: 'GRP',
          operationType: 'geo_group_upsert',
          entityKey: groupId,
          ashaId,
          createdAt: now,
          payload: {
            group_id: groupId,
            asha_id: ashaId,
            name: c.suggested_name,
            radius_km: params.radiusKm,
            is_manual: false,
            member_household_ids: c.household_ids,
            centroid_lat: c.centroid_lat,
            centroid_lng: c.centroid_lng,
            version: 1,
            created_at: now,
            updated_at: now,
            client_updated_at: now,
          },
        });
      }
    });

    this.notifyMutations();
    return {
      groups: await this.getGeoGroups(ashaId),
      excludedHouseholdIds: unverifiedOrMissingIds,
    };
  }

  async moveHouseholdToGeoGroup(params: {
    ashaId: string;
    targetGroupId: string;
    householdId: string;
  }): Promise<GeoGroupOut[]> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const targetGroupId = params.targetGroupId.trim();
    const householdId = params.householdId.trim();
    const now = new Date().toISOString();

    await db.transaction(async () => {
      const grpRows = await db.query<{
        group_id: string;
        asha_id: string;
        name: string;
        radius_km: number;
        centroid_lat: number | null;
        centroid_lng: number | null;
        version: number;
        created_at: string;
      }>(`SELECT * FROM geo_group WHERE group_id = ?;`, [targetGroupId]);
      if (grpRows.length === 0 || grpRows[0].asha_id !== ashaId) {
        throw new Error(`Geographic group '${targetGroupId}' not found for ${ashaId}.`);
      }

      const loc = await this.getHouseholdLocation(householdId);
      if (loc.asha_id !== ashaId) {
        throw new Error(`Household '${householdId}' is not assigned to ${ashaId}.`);
      }
      if (loc.verification_status !== 'VERIFIED') {
        throw new Error('Only households with VERIFIED coordinates can join distance groups.');
      }

      // Remove household from any other group owned by this ASHA before adding to target
      await db.run(
        `DELETE FROM geo_group_member
         WHERE household_id = ? AND group_id IN (SELECT group_id FROM geo_group WHERE asha_id = ?);`,
        [householdId, ashaId],
      );
      await db.run(
        `INSERT OR REPLACE INTO geo_group_member (group_id, household_id, assigned_by, is_manual_override, assigned_at)
         VALUES (?, ?, ?, 1, ?);`,
        [targetGroupId, householdId, ashaId, now],
      );

      const members = await db.query<{ household_id: string }>(
        `SELECT household_id FROM geo_group_member WHERE group_id = ? ORDER BY household_id ASC;`,
        [targetGroupId],
      );
      const nextVersion = Number(grpRows[0].version) + 1;

      await db.run(
        `UPDATE geo_group SET is_manual = 1, version = ?, updated_at = ?, sync_status = 'pending_sync' WHERE group_id = ?;`,
        [nextVersion, now, targetGroupId],
      );

      await enqueueSyncOperationInTx(db, {
        prefix: 'GRP',
        operationType: 'geo_group_upsert',
        entityKey: targetGroupId,
        ashaId,
        createdAt: now,
        payload: {
          group_id: targetGroupId,
          asha_id: ashaId,
          name: grpRows[0].name,
          radius_km: Number(grpRows[0].radius_km),
          is_manual: true,
          member_household_ids: members.map((m) => m.household_id),
          centroid_lat: grpRows[0].centroid_lat,
          centroid_lng: grpRows[0].centroid_lng,
          version: nextVersion,
          created_at: grpRows[0].created_at,
          updated_at: now,
          client_updated_at: now,
        },
      });
    });

    this.notifyMutations();
    return await this.getGeoGroups(ashaId);
  }

  async getGeoGroups(ashaId: string): Promise<GeoGroupOut[]> {
    const { db } = await this.getDb();
    const groups = await db.query<{
      group_id: string;
      asha_id: string;
      name: string;
      radius_km: number;
      is_manual: number;
      centroid_lat: number | null;
      centroid_lng: number | null;
      version: number;
      created_at: string;
      updated_at: string;
      sync_status: CareEventSyncStatus;
    }>(`SELECT * FROM geo_group WHERE asha_id = ? ORDER BY updated_at DESC, group_id ASC;`, [
      ashaId.trim(),
    ]);

    const out: GeoGroupOut[] = [];
    for (const g of groups) {
      const mems = await db.query<{ household_id: string }>(
        `SELECT household_id FROM geo_group_member WHERE group_id = ? ORDER BY household_id ASC;`,
        [g.group_id],
      );
      out.push({
        group_id: g.group_id,
        asha_id: g.asha_id,
        name: g.name,
        radius_km: Number(g.radius_km),
        is_manual: Boolean(g.is_manual),
        member_household_ids: mems.map((m) => m.household_id),
        centroid_lat: g.centroid_lat !== null ? Number(g.centroid_lat) : null,
        centroid_lng: g.centroid_lng !== null ? Number(g.centroid_lng) : null,
        version: Number(g.version),
        created_at: g.created_at,
        updated_at: g.updated_at,
        sync_status: g.sync_status,
      });
    }
    return out;
  }

  async createPrioritySafeRoutePlan(params: {
    ashaId: string;
    name?: string;
    householdIds?: string[];
    startLat?: number | null;
    startLng?: number | null;
  }): Promise<RoutePlanOut> {
    const { db } = await this.getDb();
    const ashaId = params.ashaId.trim();
    const planDate = this.getOperationalDate();
    const allLocs = await this.getHouseholdLocations({ ashaId });
    const filteredLocs =
      params.householdIds && params.householdIds.length > 0
        ? allLocs.filter((l) => params.householdIds!.includes(l.household_id))
        : allLocs;

    const planned = buildPrioritySafeRouteSequence({
      households: filteredLocs,
      startLat: params.startLat,
      startLng: params.startLng,
    });
    if (planned.stops.length === 0) {
      throw new Error(
        'No households with VERIFIED GPS coordinates are available to build a route.',
      );
    }

    const routeId = `RT-${ashaId}-${planDate}-${Date.now().toString(36)}`;
    const routeName = params.name?.trim() || `Field Route ${planDate}`;
    const now = new Date().toISOString();

    await db.transaction(async () => {
      await db.run(
        `INSERT INTO route_plan (
          route_id, asha_id, plan_date, name, total_straight_line_km, clinical_tier_enforced,
          status, start_lat, start_lng, version, created_at, updated_at, sync_status
        ) VALUES (?, ?, ?, ?, ?, 1, 'ACTIVE', ?, ?, 1, ?, ?, 'pending_sync');`,
        [
          routeId,
          ashaId,
          planDate,
          routeName,
          planned.totalStraightLineKm,
          params.startLat ?? null,
          params.startLng ?? null,
          now,
          now,
        ],
      );

      for (let i = 0; i < planned.stops.length; i += 1) {
        const s = planned.stops[i];
        await db.run(
          `INSERT INTO route_stop (
            stop_id, route_id, household_id, stop_order, highest_priority_snapshot,
            due_count_snapshot, straight_line_from_prev_km, visit_status, visited_at, notes, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, NULL, ?);`,
          [
            `RS-${routeId}-${i + 1}`,
            routeId,
            s.household_id,
            i + 1,
            s.highest_priority_snapshot,
            s.due_count_snapshot,
            s.straight_line_from_prev_km,
            now,
          ],
        );
      }

      await db.run(
        `INSERT INTO route_audit_log (
          audit_id, route_id, household_id, actor_id, action, detail_json, created_at
        ) VALUES (?, ?, NULL, ?, 'CREATED', ?, ?);`,
        [
          `RAL-${routeId}-CRT`,
          routeId,
          ashaId,
          JSON.stringify({
            stop_count: planned.stops.length,
            total_straight_line_km: planned.totalStraightLineKm,
            excluded_count: planned.excludedHouseholdIds.length,
          }),
          now,
        ],
      );

      const savedRoute = await this.readRoutePlanInTx(db, routeId);
      await enqueueSyncOperationInTx(db, {
        prefix: 'RTE',
        operationType: 'route_plan_upsert',
        entityKey: routeId,
        ashaId,
        createdAt: now,
        payload: {
          ...savedRoute,
          client_updated_at: now,
        },
      });
    });

    this.notifyMutations();
    return (await this.getRoutePlans(ashaId)).find((r) => r.route_id === routeId)!;
  }

  async reorderRouteStops(params: {
    routeId: string;
    ashaId: string;
    orderedStopIds: string[];
  }): Promise<RoutePlanOut> {
    const { db } = await this.getDb();
    const routeId = params.routeId.trim();
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    await db.transaction(async () => {
      const route = await this.readRoutePlanInTx(db, routeId);
      if (!route || route.asha_id !== ashaId) {
        throw new Error(`Route plan '${routeId}' not found for ${ashaId}.`);
      }

      const stopById = new Map(route.stops.map((s) => [s.stop_id, s]));
      if (
        params.orderedStopIds.length !== route.stops.length ||
        params.orderedStopIds.some((id) => !stopById.has(id))
      ) {
        throw new Error('Ordered stop list must contain exact route stop IDs.');
      }

      const orderedHouseholds = params.orderedStopIds.map((id) => stopById.get(id)!.household_id);
      const locs = await this.getHouseholdLocations({ ashaId });
      const locMap = new Map(locs.map((l) => [l.household_id, l]));
      const { legDistancesKm, totalKm } = recalculateRouteDistances(
        orderedHouseholds,
        locMap,
        route.start_lat,
        route.start_lng,
      );

      for (let i = 0; i < params.orderedStopIds.length; i += 1) {
        await db.run(
          `UPDATE route_stop
           SET stop_order = ?, straight_line_from_prev_km = ?, updated_at = ?
           WHERE stop_id = ?;`,
          [i + 1, legDistancesKm[i], now, params.orderedStopIds[i]],
        );
      }

      const nextVersion = Number(route.version) + 1;
      await db.run(
        `UPDATE route_plan
         SET total_straight_line_km = ?, version = ?, updated_at = ?, sync_status = 'pending_sync'
         WHERE route_id = ?;`,
        [totalKm, nextVersion, now, routeId],
      );

      await db.run(
        `INSERT INTO route_audit_log (
          audit_id, route_id, household_id, actor_id, action, detail_json, created_at
        ) VALUES (?, ?, NULL, ?, 'REORDERED', ?, ?);`,
        [
          `RAL-${routeId}-REORD-${Date.now().toString(36)}`,
          routeId,
          ashaId,
          JSON.stringify({ ordered_stop_ids: params.orderedStopIds, total_straight_line_km: totalKm }),
          now,
        ],
      );

      const updatedRoute = await this.readRoutePlanInTx(db, routeId);
      await enqueueSyncOperationInTx(db, {
        prefix: 'RTE',
        operationType: 'route_plan_upsert',
        entityKey: routeId,
        ashaId,
        createdAt: now,
        payload: { ...updatedRoute, client_updated_at: now },
      });
    });

    this.notifyMutations();
    return (await this.getRoutePlans(ashaId)).find((r) => r.route_id === routeId)!;
  }

  async updateRouteStopStatus(params: {
    routeId: string;
    stopId: string;
    ashaId: string;
    visitStatus: RouteStopVisitStatus;
    notes?: string;
  }): Promise<RoutePlanOut> {
    const { db } = await this.getDb();
    const routeId = params.routeId.trim();
    const stopId = params.stopId.trim();
    const ashaId = params.ashaId.trim();
    const now = new Date().toISOString();

    await db.transaction(async () => {
      const route = await this.readRoutePlanInTx(db, routeId);
      if (!route || route.asha_id !== ashaId) {
        throw new Error(`Route plan '${routeId}' not found for ${ashaId}.`);
      }
      const stop = route.stops.find((s) => s.stop_id === stopId);
      if (!stop) {
        throw new Error(`Route stop '${stopId}' not found in route '${routeId}'.`);
      }

      const visitedAt = params.visitStatus === 'VISITED' ? now : null;
      await db.run(
        `UPDATE route_stop SET visit_status = ?, visited_at = ?, notes = ?, updated_at = ? WHERE stop_id = ?;`,
        [params.visitStatus, visitedAt, params.notes?.trim() || null, now, stopId],
      );

      const refreshedStops = await db.query<{ visit_status: RouteStopVisitStatus }>(
        `SELECT visit_status FROM route_stop WHERE route_id = ?;`,
        [routeId],
      );
      const allDone = refreshedStops.every((s) => s.visit_status !== 'PENDING');
      const nextRouteStatus: RoutePlanStatus = allDone ? 'COMPLETED' : 'ACTIVE';
      const nextVersion = Number(route.version) + 1;

      await db.run(
        `UPDATE route_plan SET status = ?, version = ?, updated_at = ?, sync_status = 'pending_sync' WHERE route_id = ?;`,
        [nextRouteStatus, nextVersion, now, routeId],
      );

      await db.run(
        `INSERT INTO route_audit_log (
          audit_id, route_id, household_id, actor_id, action, detail_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          `RAL-${routeId}-${params.visitStatus}-${Date.now().toString(36)}`,
          routeId,
          stop.household_id,
          ashaId,
          params.visitStatus === 'SKIPPED' ? 'STOP_SKIPPED' : 'STOP_VISITED',
          JSON.stringify({ stop_id: stopId, visit_status: params.visitStatus }),
          now,
        ],
      );

      if (params.visitStatus === 'VISITED') {
        await db.run(
          `INSERT INTO care_event (
            event_id, household_id, member_id, event_type, event_payload,
            occurred_at, created_at, actor_id, source_reference, sync_status
          ) VALUES (?, ?, NULL, 'ROUTE_STOP_VISITED', ?, ?, ?, ?, ?, 'pending_sync');`,
          [
            `CE-${stopId}-${Date.now().toString(36)}`,
            stop.household_id,
            JSON.stringify({ route_id: routeId, stop_id: stopId }),
            now,
            now,
            ashaId,
            routeId,
          ],
        );
      }

      const updatedRoute = await this.readRoutePlanInTx(db, routeId);
      await enqueueSyncOperationInTx(db, {
        prefix: 'RTE',
        operationType: 'route_plan_upsert',
        entityKey: routeId,
        ashaId,
        createdAt: now,
        payload: { ...updatedRoute, client_updated_at: now },
      });
    });

    this.notifyMutations();
    return (await this.getRoutePlans(ashaId)).find((r) => r.route_id === routeId)!;
  }

  private async readRoutePlanInTx(
    db: SqliteDatabase,
    routeId: string,
  ): Promise<RoutePlanOut | null> {
    const routes = await db.query<{
      route_id: string;
      asha_id: string;
      plan_date: string;
      name: string;
      total_straight_line_km: number;
      status: RoutePlanStatus;
      start_lat: number | null;
      start_lng: number | null;
      version: number;
      created_at: string;
      updated_at: string;
      sync_status: CareEventSyncStatus;
    }>(`SELECT * FROM route_plan WHERE route_id = ?;`, [routeId]);
    if (routes.length === 0) return null;
    const r = routes[0];
    const stopRows = await db.query<{
      stop_id: string;
      route_id: string;
      household_id: string;
      house_no: string;
      head_name: string;
      village: string;
      latitude: number | null;
      longitude: number | null;
      location_verification_status: LocationVerificationStatus | null;
      stop_order: number;
      highest_priority_snapshot: number | null;
      due_count_snapshot: number;
      live_pending_visits_count: number | null;
      live_highest_priority: number | null;
      live_open_followup_tasks_count: number | null;
      live_verified_observations_count: number | null;
      straight_line_from_prev_km: number;
      visit_status: RouteStopVisitStatus;
      visited_at: string | null;
      notes: string | null;
      updated_at: string;
    }>(
      `SELECT rs.*, h.house_no, h.head_name, h.village, hl.latitude, hl.longitude,
              COALESCE(hl.verification_status, 'LOCATION_MISSING') AS location_verification_status,
              (SELECT COUNT(*) FROM visit v
               LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
               WHERE v.household_id = rs.household_id AND vc.visit_key IS NULL) AS live_pending_visits_count,
              (SELECT MIN(v.priority) FROM visit v
               LEFT JOIN visit_completion vc ON vc.visit_key = v.visit_key
               WHERE v.household_id = rs.household_id AND vc.visit_key IS NULL) AS live_highest_priority,
              (SELECT COUNT(*) FROM followup_task ft
               WHERE ft.household_id = rs.household_id AND ft.status IN ('PENDING', 'OVERDUE', 'RESCHEDULED')) AS live_open_followup_tasks_count,
              (SELECT COUNT(*) FROM verified_observation vo
               WHERE vo.household_id = rs.household_id AND vo.verification_status IN ('CONFIRMED', 'CORRECTED')) AS live_verified_observations_count
       FROM route_stop rs
       JOIN household h ON h.household_id = rs.household_id
       LEFT JOIN household_location hl ON hl.household_id = rs.household_id
       WHERE rs.route_id = ?
       ORDER BY rs.stop_order ASC;`,
      [routeId],
    );
    const stops: RouteStopOut[] = stopRows.map((s) => ({
      stop_id: s.stop_id,
      route_id: s.route_id,
      household_id: s.household_id,
      house_no: s.house_no,
      head_name: s.head_name,
      village: s.village,
      latitude: s.latitude !== null ? Number(s.latitude) : null,
      longitude: s.longitude !== null ? Number(s.longitude) : null,
      location_verification_status: (s.location_verification_status ?? 'LOCATION_MISSING') as LocationVerificationStatus,
      stop_order: Number(s.stop_order),
      highest_priority_snapshot:
        s.highest_priority_snapshot !== null
          ? (Number(s.highest_priority_snapshot) as VisitPriority)
          : null,
      due_count_snapshot: Number(s.due_count_snapshot),
      live_pending_visits_count: Number(s.live_pending_visits_count ?? 0),
      live_highest_priority:
        s.live_highest_priority !== null && s.live_highest_priority !== undefined
          ? (Number(s.live_highest_priority) as VisitPriority)
          : null,
      live_open_followup_tasks_count: Number(s.live_open_followup_tasks_count ?? 0),
      live_verified_observations_count: Number(s.live_verified_observations_count ?? 0),
      straight_line_from_prev_km: Number(s.straight_line_from_prev_km),
      visit_status: s.visit_status,
      visited_at: s.visited_at ?? null,
      notes: s.notes ?? null,
      updated_at: s.updated_at,
    }));

    return {
      route_id: r.route_id,
      asha_id: r.asha_id,
      plan_date: r.plan_date,
      name: r.name,
      total_straight_line_km: Number(r.total_straight_line_km),
      distance_kind: 'straight_line_haversine',
      clinical_tier_enforced: true,
      status: r.status,
      start_lat: r.start_lat !== null ? Number(r.start_lat) : null,
      start_lng: r.start_lng !== null ? Number(r.start_lng) : null,
      stops,
      version: Number(r.version),
      created_at: r.created_at,
      updated_at: r.updated_at,
      sync_status: r.sync_status,
    };
  }

  async getRoutePlans(ashaId: string): Promise<RoutePlanOut[]> {
    const { db } = await this.getDb();
    const rows = await db.query<{ route_id: string }>(
      `SELECT route_id FROM route_plan WHERE asha_id = ? ORDER BY created_at DESC;`,
      [ashaId.trim()],
    );
    const out: RoutePlanOut[] = [];
    for (const r of rows) {
      const full = await this.readRoutePlanInTx(db, r.route_id);
      if (full) out.push(full);
    }
    return out;
  }

  async getRouteAuditLog(routeId: string): Promise<RouteAuditLogOut[]> {
    const { db } = await this.getDb();
    return await db.query<RouteAuditLogOut>(
      `SELECT * FROM route_audit_log WHERE route_id = ? ORDER BY created_at DESC;`,
      [routeId.trim()],
    );
  }
}

function safeParseRecord(raw: string): Record<string, string | null> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string | null>) : {};
  } catch {
    return {};
  }
}

function safeParseUnknownObj(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function safeParseArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function formatCrossFeatureCareEventTitle(
  eventType: string,
  payload: Record<string, unknown>,
): string {
  const str = (key: string): string => {
    const v = payload[key];
    return typeof v === 'string' && v.trim() ? v.trim() : '';
  };

  switch (eventType) {
    case 'TASK_CREATED': {
      const title = str('title');
      const due = str('due_date');
      return title
        ? `Follow-up scheduled: ${title}${due ? ` (Due ${due})` : ''}`
        : 'Follow-up task scheduled';
    }
    case 'TASK_RESCHEDULED': {
      const dt = str('rescheduled_date');
      const reason = str('reschedule_reason');
      return `Follow-up rescheduled${dt ? ` to ${dt}` : ''}${reason ? ` — ${reason}` : ''}`;
    }
    case 'TASK_COMPLETED': {
      const notes = str('notes');
      return notes ? `Follow-up completed — ${notes}` : 'Follow-up task completed';
    }
    case 'VISIT_COMPLETED': {
      const item = str('due_item');
      return item ? `Visit completed: ${item}` : 'Visit item completed';
    }
    case 'ALERT_ACKNOWLEDGED': {
      const status = str('status');
      return status ? `Alert ${status.toLowerCase()}` : 'Alert status updated';
    }
    case 'DOCUMENT_SCANNED': {
      const lang = str('language_mode');
      return `Document scanned (${lang || 'OCR'})`;
    }
    case 'DOCUMENT_OBSERVATION_VERIFIED': {
      const label = str('field_label');
      const val = str('verified_value');
      const unit = str('unit');
      const status = str('verification_status') || str('action');
      if (label && val) {
        return `OCR verified (${status || 'CONFIRMED'}): ${label} = ${val}${unit ? ` ${unit}` : ''}`;
      }
      return 'OCR observation human-verified';
    }
    case 'HOUSEHOLD_LOCATION_UPDATED': {
      const vs = str('verification_status');
      return `GPS location updated (${vs || 'UNVERIFIED'})`;
    }
    case 'ROUTE_STOP_VISITED': {
      const vs = str('visit_status');
      return `Route stop marked ${vs || 'VISITED'}`;
    }
    default:
      return eventType.replace(/_/g, ' ');
  }
}

export const offlineDataService = new OfflineSqliteDataService();
