/**
 * Offline-First Sync Queue Engine (HC-05 Stretch Goal Part 2).
 * - Persistent SQLite queue in `sync_queue`
 * - Crash recovery for operations stranded in `syncing`
 * - Exponential backoff for failed dispatches
 * - Real network + backend `/v1/data/health` reachability check
 * - Server-verified Bearer token + per-operation idempotency & conflict handling
 */

import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { getDataApiBaseUrl, validateTrustedBackendUrl } from '../services/api/apiConfig';
import {
  SyncBatchResponse,
  SyncOperationStatus,
  SyncOperationType,
  SyncQueueItemOut,
  SyncStatusSummary,
} from '../types/domain';
import { offlineDataService } from './offlineDataService';
import { SqliteDatabase } from './sqliteDriver';

const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 5 * 60 * 1_000; // 5 minutes
const SYNC_HTTP_TIMEOUT_MS = 8_000;
const LOCALHOST_HEALTH_TIMEOUT_MS = 1_500;

interface LocalSyncRelayPlugin {
  syncBatch(options: {
    asha_id: string;
    operations: Array<{
      operation_id: string;
      operation_type: string;
      entity_key: string;
      asha_id: string;
      created_at: string;
      payload: Record<string, unknown>;
    }>;
  }): Promise<SyncBatchResponse>;
}

const LocalSyncRelay = registerPlugin<LocalSyncRelayPlugin>('LocalSyncRelay');

function isLoopbackBaseUrl(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(url.trim());
}

interface SyncQueueRow {
  operation_id: string;
  operation_type: string;
  entity_key: string;
  asha_id: string;
  payload_json: string;
  status: string;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  conflict_detail: string | null;
  server_ack_id: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
}

export interface SyncCycleOptions {
  db?: SqliteDatabase;
  ashaId: string;
  ashaName: string;
  baseUrl?: string;
  force?: boolean;
  fetchImpl?: typeof fetch;
  networkChecker?: () => Promise<{ connected: boolean; connectionType: string }>;
}

export interface SyncCycleOutcome {
  attempted: boolean;
  summary: SyncStatusSummary;
  batchResponse?: SyncBatchResponse;
}

export function computeExponentialBackoffMs(retryCount: number): number {
  const safeCount = Math.max(0, Math.min(retryCount, 10));
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safeCount));
}

export async function getDeviceNetworkStatus(): Promise<{
  connected: boolean;
  connectionType: string;
}> {
  try {
    const status = await Network.getStatus();
    return {
      connected: Boolean(status.connected),
      connectionType: String(status.connectionType || 'unknown'),
    };
  } catch {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return {
        connected: navigator.onLine,
        connectionType: navigator.onLine ? 'browser' : 'none',
      };
    }
    return { connected: false, connectionType: 'unknown' };
  }
}

export async function recoverStuckSyncOperations(db: SqliteDatabase): Promise<number> {
  const res = await db.run(
    `UPDATE sync_queue
     SET status = 'pending', updated_at = ?
     WHERE status = 'syncing';`,
    [new Date().toISOString()],
  );
  return res.changes;
}

function mapQueueRow(row: SyncQueueRow): SyncQueueItemOut {
  return {
    operation_id: row.operation_id,
    operation_type: row.operation_type as SyncOperationType,
    entity_key: row.entity_key,
    asha_id: row.asha_id,
    status: row.status as SyncOperationStatus,
    retry_count: Number(row.retry_count),
    next_retry_at: row.next_retry_at ?? null,
    last_error: row.last_error ?? null,
    conflict_detail: row.conflict_detail ?? null,
    server_ack_id: row.server_ack_id ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    synced_at: row.synced_at ?? null,
  };
}

export class OfflineSyncEngine {
  private activeCycle: Promise<SyncCycleOutcome> | null = null;
  private lastAttemptAt: string | null = null;
  private lastSuccessAt: string | null = null;
  private lastError: string | null = null;
  private lastReachable: boolean | null = null;

  async getStatusSummary(
    ashaId?: string,
    dbOverride?: SqliteDatabase,
    networkChecker: () => Promise<{ connected: boolean; connectionType: string }> = getDeviceNetworkStatus,
  ): Promise<SyncStatusSummary> {
    const db = dbOverride ?? (await offlineDataService.resolveDb());
    const aid = ashaId?.trim();
    const rows = await db.query<{ status: string; cnt: number }>(
      aid
        ? `SELECT status, COUNT(*) AS cnt FROM sync_queue WHERE asha_id = ? GROUP BY status;`
        : `SELECT status, COUNT(*) AS cnt FROM sync_queue GROUP BY status;`,
      aid ? [aid] : [],
    );

    const counts: Record<SyncOperationStatus, number> = {
      pending: 0,
      syncing: 0,
      synced: 0,
      failed: 0,
      conflict: 0,
    };
    for (const r of rows) {
      const s = r.status as SyncOperationStatus;
      if (s in counts) counts[s] = Number(r.cnt);
    }

    const latestSynced = await db.query<{ synced_at: string | null }>(
      aid
        ? `SELECT MAX(synced_at) AS synced_at FROM sync_queue WHERE asha_id = ? AND status = 'synced';`
        : `SELECT MAX(synced_at) AS synced_at FROM sync_queue WHERE status = 'synced';`,
      aid ? [aid] : [],
    );

    const net = await networkChecker();
    const lastDbSyncedAt = latestSynced[0]?.synced_at ?? null;

    return {
      ...counts,
      totalActionable: counts.pending + counts.syncing + counts.failed + counts.conflict,
      networkConnected: net.connected,
      networkType: net.connectionType,
      backendReachable: this.lastReachable,
      lastSyncAttemptAt: this.lastAttemptAt,
      lastSuccessfulSyncAt: this.lastSuccessAt ?? lastDbSyncedAt,
      lastError: this.lastError,
    };
  }

  async listOperations(
    ashaId?: string,
    dbOverride?: SqliteDatabase,
    limit = 40,
  ): Promise<SyncQueueItemOut[]> {
    const db = dbOverride ?? (await offlineDataService.resolveDb());
    const aid = ashaId?.trim();
    const rows = await db.query<SyncQueueRow>(
      aid
        ? `SELECT * FROM sync_queue WHERE asha_id = ? ORDER BY created_at DESC LIMIT ?;`
        : `SELECT * FROM sync_queue ORDER BY created_at DESC LIMIT ?;`,
      aid ? [aid, limit] : [limit],
    );
    return rows.map(mapQueueRow);
  }

  async dismissConflictOrFailed(operationId: string, dbOverride?: SqliteDatabase): Promise<void> {
    const db = dbOverride ?? (await offlineDataService.resolveDb());
    await db.run(`DELETE FROM sync_queue WHERE operation_id = ? AND status IN ('failed', 'conflict');`, [
      operationId,
    ]);
    this.lastError = null;
    offlineDataService.notifyMutations();
  }

  async syncNow(options: SyncCycleOptions): Promise<SyncCycleOutcome> {
    if (this.activeCycle) {
      return this.activeCycle;
    }
    this.activeCycle = this.executeSyncCycle(options).finally(() => {
      this.activeCycle = null;
    });
    return this.activeCycle;
  }

  private async fetchWithTimeout(
    fetchImpl: typeof fetch | undefined,
    url: string,
    init: RequestInit,
    timeoutMs: number = SYNC_HTTP_TIMEOUT_MS,
  ): Promise<Response> {
    if (!fetchImpl && Capacitor.isNativePlatform()) {
      const headers: Record<string, string> = {};
      if (init.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)) {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
          if (typeof v === 'string') headers[k] = v;
        }
      }
      let data: unknown = undefined;
      if (typeof init.body === 'string' && init.body.trim()) {
        try {
          data = JSON.parse(init.body);
        } catch {
          data = init.body;
        }
      }
      const res = await CapacitorHttp.request({
        url,
        method: init.method ?? 'GET',
        headers,
        data,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      const bodyStr = typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? {});
      return new Response(bodyStr, {
        status: res.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const activeFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await activeFetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private async executeSyncCycle(options: SyncCycleOptions): Promise<SyncCycleOutcome> {
    const db = options.db ?? (await offlineDataService.resolveDb());
    const fetchImpl = options.fetchImpl;
    const networkChecker = options.networkChecker ?? getDeviceNetworkStatus;
    const ashaId = options.ashaId.trim();
    const ashaName = options.ashaName.trim();
    const force = Boolean(options.force);
    const nowIso = new Date().toISOString();

    await recoverStuckSyncOperations(db);
    this.lastAttemptAt = nowIso;

    const net = await networkChecker();
    if (!net.connected) {
      this.lastReachable = false;
      this.lastError = 'No network connection. Saved records remain safely queued offline.';
      const summary = await this.getStatusSummary(ashaId, db, networkChecker);
      offlineDataService.notifyMutations();
      return { attempted: false, summary };
    }

    const rawBaseUrl = (options.baseUrl ?? getDataApiBaseUrl()).trim().replace(/\/+$/, '');
    const canUseNativeRelay =
      !fetchImpl && Capacitor.isNativePlatform() && (!rawBaseUrl || isLoopbackBaseUrl(rawBaseUrl));

    if (!rawBaseUrl && !canUseNativeRelay) {
      this.lastReachable = false;
      this.lastError = 'No trusted sync backend URL configured. Saved records stay queued on device.';
      const summary = await this.getStatusSummary(ashaId, db, networkChecker);
      offlineDataService.notifyMutations();
      return { attempted: false, summary };
    }
    const urlCheck = rawBaseUrl ? validateTrustedBackendUrl(rawBaseUrl) : { valid: true, normalized: '' };
    if (!urlCheck.valid) {
      this.lastReachable = false;
      this.lastError = urlCheck.error || 'Untrusted sync backend URL rejected. Records remain queued locally.';
      const summary = await this.getStatusSummary(ashaId, db, networkChecker);
      offlineDataService.notifyMutations();
      return { attempted: false, summary };
    }
    const baseUrl = urlCheck.normalized;

    // Check if there are actually any eligible items before touching backend
    const eligibleRows = await db.query<SyncQueueRow>(
      force
        ? `SELECT * FROM sync_queue
           WHERE asha_id = ? AND status IN ('pending', 'failed')
           ORDER BY created_at ASC;`
        : `SELECT * FROM sync_queue
           WHERE asha_id = ?
             AND (
               status = 'pending'
               OR (status = 'failed' AND (next_retry_at IS NULL OR next_retry_at <= ?))
             )
           ORDER BY created_at ASC;`,
      force ? [ashaId] : [ashaId, nowIso],
    );

    const probeHealth = async (): Promise<{ ok: boolean; errMsg: string | null }> => {
      if (!baseUrl) return { ok: false, errMsg: 'No remote sync server URL configured.' };
      const healthTimeout = isLoopbackBaseUrl(baseUrl) ? LOCALHOST_HEALTH_TIMEOUT_MS : SYNC_HTTP_TIMEOUT_MS;
      try {
        const res = await this.fetchWithTimeout(
          fetchImpl,
          `${baseUrl}/v1/data/health`,
          { method: 'GET' },
          healthTimeout,
        );
        return res.ok
          ? { ok: true, errMsg: null }
          : { ok: false, errMsg: `Trusted backend health check failed (HTTP ${res.status}).` };
      } catch (err) {
        return {
          ok: false,
          errMsg: err instanceof Error ? err.message : 'Trusted backend unreachable.',
        };
      }
    };

    if (eligibleRows.length === 0) {
      // Optionally verify health on explicit Sync Now
      if (force) {
        if (canUseNativeRelay) {
          if (baseUrl) await probeHealth();
          this.lastReachable = true;
          this.lastError = null;
        } else {
          const probe = await probeHealth();
          this.lastReachable = probe.ok;
          this.lastError = probe.ok ? null : `Sync backend unreachable: ${probe.errMsg}`;
        }
      }
      const summary = await this.getStatusSummary(ashaId, db, networkChecker);
      offlineDataService.notifyMutations();
      return { attempted: false, summary };
    }

    // 1. Verify trusted backend reachability first (do NOT treat Wi-Fi alone as reachable)
    let useNativeRelayNow = false;
    const probe = await probeHealth();
    if (!probe.ok) {
      if (canUseNativeRelay) {
        useNativeRelayNow = true;
      } else {
        this.lastReachable = false;
        this.lastError = `Trusted backend unreachable (${probe.errMsg}). Items remain pending.`;
        const summary = await this.getStatusSummary(ashaId, db, networkChecker);
        offlineDataService.notifyMutations();
        return { attempted: false, summary };
      }
    }

    this.lastReachable = true;

    // 2. Obtain short-lived bearer token in memory ONLY when syncing with remote/USB HTTP backend
    let accessToken = '';
    if (!useNativeRelayNow) {
      try {
        const tokenRes = await this.fetchWithTimeout(fetchImpl, `${baseUrl}/v1/data/sync/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ asha_id: ashaId, asha_name: ashaName }),
        });
        if (!tokenRes.ok) {
          const msg = await extractHttpError(tokenRes, `Sync authentication failed (HTTP ${tokenRes.status}).`);
          await this.markBatchFailed(db, eligibleRows, msg);
          this.lastError = msg;
          const summary = await this.getStatusSummary(ashaId, db, networkChecker);
          offlineDataService.notifyMutations();
          return { attempted: true, summary };
        }
        const tokenBody = (await tokenRes.json()) as { access_token?: string };
        accessToken = String(tokenBody.access_token || '');
        if (!accessToken) {
          throw new Error('Server returned an empty sync token.');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to authenticate sync session.';
        await this.markBatchFailed(db, eligibleRows, msg);
        this.lastError = msg;
        const summary = await this.getStatusSummary(ashaId, db, networkChecker);
        offlineDataService.notifyMutations();
        return { attempted: true, summary };
      }
    }

    // 3. Mark batch as syncing cleanly in SQLite before dispatch
    const opIds = eligibleRows.map((r) => r.operation_id);
    await db.transaction(async () => {
      for (const opId of opIds) {
        await db.run(
          `UPDATE sync_queue SET status = 'syncing', updated_at = ? WHERE operation_id = ?;`,
          [nowIso, opId],
        );
      }
    });

    // 4. POST batch to trusted backend (or On-Device PHC Sync Relay when standalone)
    let batchResponse: SyncBatchResponse;
    try {
      const payload = {
        operations: eligibleRows.map((r) => ({
          operation_id: r.operation_id,
          operation_type: r.operation_type,
          entity_key: r.entity_key,
          asha_id: r.asha_id,
          created_at: r.created_at,
          payload: JSON.parse(r.payload_json) as Record<string, unknown>,
        })),
      };

      if (useNativeRelayNow) {
        batchResponse = await LocalSyncRelay.syncBatch({
          asha_id: ashaId,
          operations: payload.operations,
        });
      } else {
        const syncRes = await this.fetchWithTimeout(fetchImpl, `${baseUrl}/v1/data/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(payload),
        });

        if (!syncRes.ok) {
          const msg = await extractHttpError(syncRes, `Sync request rejected (HTTP ${syncRes.status}).`);
          await this.markBatchFailed(db, eligibleRows, msg);
          this.lastError = msg;
          const summary = await this.getStatusSummary(ashaId, db, networkChecker);
          offlineDataService.notifyMutations();
          return { attempted: true, summary };
        }

        batchResponse = (await syncRes.json()) as SyncBatchResponse;
      }
      if (!Array.isArray(batchResponse.receipts)) {
        throw new Error('Malformed server sync response: missing receipts.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync transport failure.';
      await this.markBatchFailed(db, eligibleRows, msg);
      this.lastError = msg;
      const summary = await this.getStatusSummary(ashaId, db, networkChecker);
      offlineDataService.notifyMutations();
      return { attempted: true, summary };
    }

    // 5. Commit explicit server receipts to SQLite transactionally
    const receiptMap = new Map(batchResponse.receipts.map((r) => [r.operation_id, r]));
    const updatedAt = new Date().toISOString();
    let errorMsg: string | null = null;

    await db.transaction(async () => {
      for (const row of eligibleRows) {
        const receipt = receiptMap.get(row.operation_id);
        if (!receipt) {
          const nextRetry = new Date(
            Date.now() + computeExponentialBackoffMs(row.retry_count),
          ).toISOString();
          await db.run(
            `UPDATE sync_queue
             SET status = 'failed', retry_count = retry_count + 1, next_retry_at = ?,
                 last_error = ?, updated_at = ?
             WHERE operation_id = ?;`,
            [nextRetry, 'Missing server acknowledgement receipt.', updatedAt, row.operation_id],
          );
          errorMsg = 'Some operations did not receive server acknowledgement.';
          continue;
        }

        if (receipt.status === 'accepted' || receipt.status === 'duplicate') {
          await db.run(
            `UPDATE sync_queue
             SET status = 'synced', server_ack_id = ?, last_error = NULL,
                 conflict_detail = NULL, synced_at = ?, updated_at = ?
             WHERE operation_id = ?;`,
            [
              receipt.server_ack_id ?? row.operation_id,
              batchResponse.server_time || updatedAt,
              updatedAt,
              row.operation_id,
            ],
          );
          if (row.operation_type === 'care_event_record') {
            await db.run(
              `UPDATE care_event SET sync_status = 'synced' WHERE event_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'followup_task_upsert') {
            await db.run(
              `UPDATE care_event SET sync_status = 'synced' WHERE source_reference = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'document_verification_audit') {
            await db.run(
              `UPDATE verified_observation SET sync_status = 'synced' WHERE observation_id = ?;`,
              [row.entity_key],
            );
            await db.run(
              `UPDATE care_event SET sync_status = 'synced' WHERE event_id = ?;`,
              [`CE-${row.entity_key}`],
            );
          } else if (row.operation_type === 'household_location_upsert') {
            await db.run(
              `UPDATE household_location SET sync_status = 'synced' WHERE household_id = ?;`,
              [row.entity_key],
            );
            await db.run(
              `UPDATE care_event SET sync_status = 'synced' WHERE source_reference = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'geo_group_upsert') {
            await db.run(
              `UPDATE geo_group SET sync_status = 'synced' WHERE group_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'route_plan_upsert') {
            await db.run(
              `UPDATE route_plan SET sync_status = 'synced' WHERE route_id = ?;`,
              [row.entity_key],
            );
            await db.run(
              `UPDATE care_event SET sync_status = 'synced' WHERE source_reference = ?;`,
              [row.entity_key],
            );
          }
        } else if (receipt.status === 'conflict') {
          const detail = receipt.detail || 'Server conflict: entity already updated on server.';
          await db.run(
            `UPDATE sync_queue
             SET status = 'conflict', conflict_detail = ?, last_error = ?, updated_at = ?
             WHERE operation_id = ?;`,
            [
              JSON.stringify({ detail, server_state: receipt.server_state ?? null }),
              detail,
              updatedAt,
              row.operation_id,
            ],
          );
          if (row.operation_type === 'care_event_record') {
            await db.run(
              `UPDATE care_event SET sync_status = 'conflict' WHERE event_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'document_verification_audit') {
            await db.run(
              `UPDATE verified_observation SET sync_status = 'conflict' WHERE observation_id = ?;`,
              [row.entity_key],
            );
            await db.run(
              `UPDATE care_event SET sync_status = 'conflict' WHERE event_id = ?;`,
              [`CE-${row.entity_key}`],
            );
          } else if (row.operation_type === 'household_location_upsert') {
            await db.run(
              `UPDATE household_location SET sync_status = 'conflict' WHERE household_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'geo_group_upsert') {
            await db.run(
              `UPDATE geo_group SET sync_status = 'conflict' WHERE group_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'route_plan_upsert') {
            await db.run(
              `UPDATE route_plan SET sync_status = 'conflict' WHERE route_id = ?;`,
              [row.entity_key],
            );
          }
          errorMsg = detail;
        } else {
          const detail = receipt.detail || 'Rejected by sync server.';
          const nextRetry = new Date(
            Date.now() + computeExponentialBackoffMs(row.retry_count),
          ).toISOString();
          await db.run(
            `UPDATE sync_queue
             SET status = 'failed', retry_count = retry_count + 1, next_retry_at = ?,
                 last_error = ?, updated_at = ?
             WHERE operation_id = ?;`,
            [nextRetry, detail, updatedAt, row.operation_id],
          );
          if (row.operation_type === 'care_event_record') {
            await db.run(
              `UPDATE care_event SET sync_status = 'failed' WHERE event_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'document_verification_audit') {
            await db.run(
              `UPDATE verified_observation SET sync_status = 'failed' WHERE observation_id = ?;`,
              [row.entity_key],
            );
            await db.run(
              `UPDATE care_event SET sync_status = 'failed' WHERE event_id = ?;`,
              [`CE-${row.entity_key}`],
            );
          } else if (row.operation_type === 'household_location_upsert') {
            await db.run(
              `UPDATE household_location SET sync_status = 'failed' WHERE household_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'geo_group_upsert') {
            await db.run(
              `UPDATE geo_group SET sync_status = 'failed' WHERE group_id = ?;`,
              [row.entity_key],
            );
          } else if (row.operation_type === 'route_plan_upsert') {
            await db.run(
              `UPDATE route_plan SET sync_status = 'failed' WHERE route_id = ?;`,
              [row.entity_key],
            );
          }
          errorMsg = detail;
        }
      }
    });

    if (!errorMsg && (batchResponse.accepted_count > 0 || batchResponse.duplicate_count > 0)) {
      this.lastSuccessAt = batchResponse.server_time || updatedAt;
    }
    this.lastError = errorMsg;

    const summary = await this.getStatusSummary(ashaId, db, networkChecker);
    offlineDataService.notifyMutations();
    return { attempted: true, summary, batchResponse };
  }

  private async markBatchFailed(
    db: SqliteDatabase,
    rows: SyncQueueRow[],
    errorMessage: string,
  ): Promise<void> {
    const updatedAt = new Date().toISOString();
    await db.transaction(async () => {
      for (const row of rows) {
        const nextRetry = new Date(
          Date.now() + computeExponentialBackoffMs(row.retry_count),
        ).toISOString();
        await db.run(
          `UPDATE sync_queue
           SET status = 'failed', retry_count = retry_count + 1, next_retry_at = ?,
               last_error = ?, updated_at = ?
           WHERE operation_id = ?;`,
          [nextRetry, errorMessage, updatedAt, row.operation_id],
        );
        if (row.operation_type === 'care_event_record') {
          await db.run(
            `UPDATE care_event SET sync_status = 'failed' WHERE event_id = ?;`,
            [row.entity_key],
          );
        }
      }
    });
  }
}

async function extractHttpError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return body.detail.trim();
    }
  } catch {
    // ignore JSON error
  }
  return fallback;
}

export const offlineSyncEngine = new OfflineSyncEngine();
