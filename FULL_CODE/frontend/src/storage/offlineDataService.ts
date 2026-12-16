/**
 * Offline SQLite-backed Data Service (Vidwan Phase 5 TypeScript Service Interfaces).
 * Provides deterministic, fast, read/write local storage with zero FastAPI runtime dependency.
 */

import {
  AlertStatus,
  AshaListOut,
  AshaOut,
  DataHealthOut,
  EscalationAlertItem,
  FollowupNoteOut,
  HouseholdDetailOut,
  HouseholdListOut,
  HouseholdMemberSummaryOut,
  HouseholdSummaryOut,
  MemberDetailOut,
  MemberProfileOut,
  OfflinePackageStatusOut,
  SyncOperationType,
  VisitCompletionResult,
  VisitItemOut,
  VisitListFilters,
  VisitListOut,
  VisitPriority,
  VisitStatus,
} from '../types/domain';
import { diffDaysIso } from '../data_engine/config';
import { getOperationalDateIso } from '../utils/operationalDate';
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
  completed_at: string | null;
  completion_notes: string | null;
}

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
      const visitRows = await db.query<{ visit_key: string; asha_id: string }>(
        `SELECT visit_key, asha_id FROM visit WHERE visit_key = ?;`,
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
   * Clean local member context payload prepared for Akhil's future on-device AI plugin.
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
      note: 'Showing deterministic VIS-2.3 / VIS-5.1 high-risk alerts from local SQLite (persisted locally). Live free-text AI danger-sign escalation remains PENDING Akhil’s on-device AI module.',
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
}

export const offlineDataService = new OfflineSqliteDataService();
