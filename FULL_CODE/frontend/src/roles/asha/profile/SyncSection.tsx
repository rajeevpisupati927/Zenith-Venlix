import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  RefreshCw,
  Server,
  Trash2,
} from 'lucide-react';
import { SyncBatchResponse, SyncQueueItemOut, SyncStatusSummary } from '../../../types/domain';
import {
  getDataApiBaseUrl,
  setRuntimeApiUrls,
  validateTrustedBackendUrl,
} from '../../../services/api/apiConfig';
import { dataService } from '../../../services/data/dataService';
import { t } from '../../../i18n/strings';
import { formatDay, formatTime } from '../../../utils/formatDate';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  Input,
  ListRow,
  SectionHeader,
  StatusChip,
  TechnicalDetails,
} from '../../../components/common';

const OP_TYPE_LABELS: Record<string, string> = {
  visit_completion: 'Visit completed',
  alert_status_update: 'Alert updated',
  followup_note: 'Follow-up note',
  followup_task_upsert: 'Follow-up task',
  care_event_record: 'Care timeline event',
  document_verification_audit: 'Document verification',
  household_location_upsert: 'Household location',
  geo_group_upsert: 'Village cluster update',
  route_plan_upsert: 'Field route plan',
};

interface SyncSectionProps {
  ashaId?: string;
  isOfflineSqlite: boolean;
  mode: string;
  syncSummary: SyncStatusSummary | null;
  syncing: boolean;
  onSyncNow: (force?: boolean) => Promise<{
    summary: SyncStatusSummary;
    batchResponse?: SyncBatchResponse | null;
  } | null>;
  onRefreshSync: () => Promise<void>;
}

export const SyncSection: React.FC<SyncSectionProps> = ({
  ashaId,
  isOfflineSqlite,
  mode,
  syncSummary,
  syncing,
  onSyncNow,
  onRefreshSync,
}) => {
  const [actionBanner, setActionBanner] = useState<{
    variant: 'info' | 'warn' | 'danger';
    text: string;
  } | null>(null);
  const [queueSheet, setQueueSheet] = useState<'pending' | 'review' | 'synced' | null>(null);
  const [operations, setOperations] = useState<SyncQueueItemOut[]>([]);
  const [loadingOps, setLoadingOps] = useState(false);
  const [serverEditorOpen, setServerEditorOpen] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getDataApiBaseUrl());
  const [activeServerUrl, setActiveServerUrl] = useState(() => getDataApiBaseUrl());
  const [serverUrlError, setServerUrlError] = useState<string | null>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);

  const pendingCount = syncSummary?.pending ?? 0;
  const reviewCount = (syncSummary?.conflict ?? 0) + (syncSummary?.failed ?? 0);
  const syncedCount = syncSummary?.synced ?? 0;
  const lastSyncLabel = syncSummary?.lastSuccessfulSyncAt
    ? `Last synced ${formatDay(syncSummary.lastSuccessfulSyncAt)} at ${formatTime(syncSummary.lastSuccessfulSyncAt)}`
    : 'Not synced with server yet';

  const loadOperations = useCallback(async () => {
    if (!isOfflineSqlite || !ashaId) {
      setOperations([]);
      return;
    }
    setLoadingOps(true);
    try {
      const ops = await dataService.listSyncOperations(ashaId, 50);
      setOperations(ops);
    } catch {
      setOperations([]);
    } finally {
      setLoadingOps(false);
    }
  }, [isOfflineSqlite, ashaId]);

  useEffect(() => {
    void loadOperations();
  }, [loadOperations, syncSummary?.pending, syncSummary?.failed, syncSummary?.conflict, syncSummary?.synced]);

  const handleTriggerSync = async () => {
    setActionBanner(null);
    const currentUrl = getDataApiBaseUrl();
    setActiveServerUrl(currentUrl);
    const out = await onSyncNow(true);
    await loadOperations();
    if (!out) return;
    if (out.batchResponse) {
      const b = out.batchResponse;
      const doneCount = b.accepted_count + b.duplicate_count;
      if (b.conflict_count > 0 || b.rejected_count > 0) {
        setActionBanner({
          variant: 'warn',
          text: `Sync finished: ${doneCount} synced, ${b.conflict_count} conflict(s), ${b.rejected_count} rejected.`,
        });
      } else if (b.local_relay) {
        setActionBanner({
          variant: 'info',
          text: `Synced ${b.accepted_count} new update(s) via On-Device PHC Sync Relay${b.duplicate_count > 0 ? ` (${b.duplicate_count} already archived)` : ''}.`,
        });
      } else {
        setActionBanner({
          variant: 'info',
          text: `Synced ${b.accepted_count} new update(s) successfully${b.duplicate_count > 0 ? ` (${b.duplicate_count} already saved on server)` : ''}.`,
        });
      }
    } else if (out.summary.lastError) {
      setActionBanner({
        variant: 'info',
        text: `${out.summary.lastError} Your offline data remains safely saved on this phone.`,
      });
    } else if (out.summary.pending === 0 && out.summary.failed === 0 && out.summary.conflict === 0) {
      setActionBanner({
        variant: 'info',
        text: 'All local changes are already synced.',
      });
    } else {
      setActionBanner({
        variant: 'info',
        text: `${out.summary.pending} change(s) queued safely offline.`,
      });
    }
  };

  const handleSaveServerUrlAndSync = async (overrideUrl?: string) => {
    setServerUrlError(null);
    const candidate = (overrideUrl ?? serverUrlInput).trim();
    const check = validateTrustedBackendUrl(candidate);
    if (!check.valid) {
      setServerUrlError(check.error || 'Invalid server URL.');
      return;
    }
    try {
      setRuntimeApiUrls({ dataBaseUrl: check.normalized });
      setServerUrlInput(check.normalized);
      setActiveServerUrl(check.normalized);
      setServerEditorOpen(false);
      await onRefreshSync();
      if (check.normalized) {
        await handleTriggerSync();
      } else {
        setActionBanner({
          variant: 'info',
          text: 'Cleared sync server URL. Changes continue saving locally in SQLite.',
        });
      }
    } catch (err) {
      setServerUrlError(err instanceof Error ? err.message : 'Unable to save sync server URL.');
    }
  };

  const handleDismissOp = async (operationId: string) => {
    await dataService.dismissSyncOperation(operationId);
    await onRefreshSync();
    await loadOperations();
  };

  const handleCopyQueueBackup = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(operations, null, 2));
      setCopiedBackup(true);
      window.setTimeout(() => setCopiedBackup(false), 1800);
    } catch {
      // Ignore clipboard failures in locked contexts
    }
  };

  const filteredSheetOps = operations.filter((op) => {
    if (queueSheet === 'pending') return op.status === 'pending' || op.status === 'syncing';
    if (queueSheet === 'review') return op.status === 'failed' || op.status === 'conflict';
    if (queueSheet === 'synced') return op.status === 'synced';
    return false;
  });

  return (
    <div id="sync" style={{ scrollMarginTop: 72 }}>
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <SectionHeader
          title="Sync and review"
          action={
            <StatusChip
              variant={
                reviewCount > 0
                  ? 'warn'
                  : pendingCount > 0
                    ? 'info'
                    : isOfflineSqlite
                      ? 'success'
                      : 'info'
              }
            >
              {reviewCount > 0
                ? t('sync.needsReview')
                : pendingCount > 0
                  ? `${pendingCount} waiting`
                  : isOfflineSqlite
                    ? t('sync.synced')
                    : mode === 'dev_mock'
                      ? t('ai.badgePreview')
                      : 'Connected'}
            </StatusChip>
          }
        />

        {!isOfflineSqlite ? (
          <Banner variant="info">
            Sync queue runs when offline storage mode is active. Open Settings › Advanced below to switch modes.
          </Banner>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{lastSyncLabel}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, overflowWrap: 'anywhere' }}>
                  Server: <code>{activeServerUrl || 'On-device PHC sync relay'}</code>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  leftIcon={<Server size={15} strokeWidth={1.75} />}
                  onClick={() => setServerEditorOpen((v) => !v)}
                >
                  Server
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={syncing}
                  leftIcon={<RefreshCw size={16} strokeWidth={1.75} />}
                  onClick={() => void handleTriggerSync()}
                >
                  Sync now
                </Button>
              </div>
            </div>

            {serverEditorOpen && (
              <div className="ss-inner-section" style={{ paddingTop: 6 }}>
                <Input
                  label="Trusted Sync Server URL"
                  placeholder="http://127.0.0.1:8001 or https://..."
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  error={serverUrlError || undefined}
                />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleSaveServerUrlAndSync('http://127.0.0.1:8001')}
                  >
                    Use USB / Local (:8001)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleSaveServerUrlAndSync()}
                  >
                    Save &amp; Sync
                  </Button>
                </div>
              </div>
            )}

            {reviewCount > 0 && syncSummary && (
              <Banner variant="warn">
                <strong>{t('sync.needsReview')}:</strong> {syncSummary.failed} failed,{' '}
                {syncSummary.conflict} conflict{syncSummary.conflict === 1 ? '' : 's'}.
                {syncSummary.lastError ? ` ${syncSummary.lastError}` : ''}
              </Banner>
            )}

            <div className="ss-inner-section" style={{ paddingTop: 4 }}>
              <ListRow
                leading={<Cloud size={20} strokeWidth={1.75} />}
                title={`${pendingCount} waiting`}
                subtitle="Changes saved on this phone waiting to upload"
                trailing={
                  pendingCount > 0 ? (
                    <StatusChip variant="neutral">{pendingCount}</StatusChip>
                  ) : (
                    <StatusChip variant="success">{t('sync.synced')}</StatusChip>
                  )
                }
                showChevron
                onClick={() => setQueueSheet('pending')}
              />
              <ListRow
                leading={
                  reviewCount > 0 ? (
                    <AlertTriangle size={20} strokeWidth={1.75} style={{ color: 'var(--status-warn-fg)' }} />
                  ) : (
                    <CheckCircle2 size={20} strokeWidth={1.75} style={{ color: 'var(--status-success-fg)' }} />
                  )
                }
                title={`${reviewCount} need your review`}
                subtitle="Sync conflicts or failed updates"
                trailing={
                  reviewCount > 0 ? <StatusChip variant="warn">{reviewCount}</StatusChip> : undefined
                }
                showChevron
                onClick={() => setQueueSheet('review')}
              />
              <ListRow
                leading={<CheckCircle2 size={20} strokeWidth={1.75} style={{ color: 'var(--status-success-fg)' }} />}
                title={`${syncedCount} synced`}
                subtitle="Changes uploaded and acknowledged by server"
                trailing={<StatusChip variant="success">{syncedCount}</StatusChip>}
                showChevron
                divider={false}
                onClick={() => setQueueSheet('synced')}
              />
            </div>

            {actionBanner && (
              <Banner variant={actionBanner.variant}>{actionBanner.text}</Banner>
            )}

            <TechnicalDetails>
              <div>Network: <code>{syncSummary?.networkConnected ? syncSummary.networkType : 'Offline'}</code></div>
              <div>Synced total: <code>{syncedCount}</code></div>
              {syncSummary?.lastSuccessfulSyncAt && (
                <div>Last synced timestamp: <code>{syncSummary.lastSuccessfulSyncAt}</code></div>
              )}
              {syncSummary?.lastError && <div>Last error: <code>{syncSummary.lastError}</code></div>}
            </TechnicalDetails>
          </>
        )}
      </Card>

      <BottomSheet
        open={Boolean(queueSheet)}
        onClose={() => setQueueSheet(null)}
        title={
          queueSheet === 'pending'
            ? `${pendingCount} waiting`
            : queueSheet === 'review'
              ? `${reviewCount} need your review`
              : `${syncedCount} synced`
        }
        footer={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {operations.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={copiedBackup ? <Check size={14} /> : <Copy size={14} />}
                onClick={() => void handleCopyQueueBackup()}
              >
                {copiedBackup ? 'Copied JSON' : 'Copy Queue JSON'}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              loading={syncing}
              leftIcon={<RefreshCw size={14} />}
              onClick={() => void handleTriggerSync()}
            >
              Sync now
            </Button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {loadingOps ? (
            <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>Loading sync queue...</div>
          ) : filteredSheetOps.length === 0 ? (
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {queueSheet === 'pending'
                ? 'No pending local changes right now.'
                : queueSheet === 'review'
                  ? 'No sync conflicts or failed updates.'
                  : 'No operations have been synced to the server yet.'}
            </p>
          ) : (
            filteredSheetOps.map((op) => (
              <Card key={op.operation_id} padding={12} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
                    {OP_TYPE_LABELS[op.operation_type] || op.operation_type}
                  </strong>
                  <StatusChip
                    variant={
                      op.status === 'synced'
                        ? 'success'
                        : op.status === 'conflict' || op.status === 'failed'
                          ? 'warn'
                          : 'neutral'
                    }
                  >
                    {op.status}
                  </StatusChip>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
                  Record: <code>{op.entity_key}</code>
                </div>
                <div className="ss-date-nowrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Saved {formatDay(op.created_at)} at {formatTime(op.created_at)}
                  {op.retry_count > 0 ? ` · Retries: ${op.retry_count}` : ''}
                </div>
                {op.last_error && (
                  <div style={{ fontSize: 12, color: 'var(--status-warn-fg)', overflowWrap: 'anywhere' }}>
                    {op.last_error}
                  </div>
                )}
                {(op.status === 'failed' || op.status === 'conflict') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    leftIcon={<Trash2 size={14} />}
                    onClick={() => void handleDismissOp(op.operation_id)}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    Dismiss item
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>
      </BottomSheet>
    </div>
  );
};
