import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cloud, RefreshCw } from 'lucide-react';
import { SyncBatchResponse, SyncStatusSummary } from '../../../types/domain';
import { t } from '../../../i18n/strings';
import { formatDay, formatTime } from '../../../utils/formatDate';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ListRow,
  SectionHeader,
  StatusChip,
  TechnicalDetails,
} from '../../../components/common';

interface SyncSectionProps {
  isOfflineSqlite: boolean;
  mode: string;
  syncSummary: SyncStatusSummary | null;
  syncing: boolean;
  onSyncNow: (force?: boolean) => Promise<{
    summary: SyncStatusSummary;
    batchResponse?: SyncBatchResponse | null;
  } | null>;
}

export const SyncSection: React.FC<SyncSectionProps> = ({
  isOfflineSqlite,
  mode,
  syncSummary,
  syncing,
  onSyncNow,
}) => {
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [queueSheet, setQueueSheet] = useState<'pending' | 'review' | null>(null);

  const pendingCount = syncSummary?.pending ?? 0;
  const reviewCount = (syncSummary?.conflict ?? 0) + (syncSummary?.failed ?? 0);
  const lastSyncLabel = syncSummary?.lastSuccessfulSyncAt
    ? `Last synced ${formatDay(syncSummary.lastSuccessfulSyncAt)} at ${formatTime(syncSummary.lastSuccessfulSyncAt)}`
    : 'Not synced yet';

  const handleTriggerSync = async () => {
    setActionMsg(null);
    const out = await onSyncNow(true);
    if (!out) return;
    if (out.batchResponse) {
      const b = out.batchResponse;
      setActionMsg(
        `Sync finished: ${b.accepted_count} accepted, ${b.duplicate_count} already saved, ${b.conflict_count} need review, ${b.rejected_count} rejected.`,
      );
    } else if (out.summary.lastError) {
      setActionMsg(out.summary.lastError);
    } else {
      setActionMsg('Everything is already synced.');
    }
  };

  return (
    <div id="sync" style={{ scrollMarginTop: 72 }}>
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <SectionHeader
          title="Sync and review"
          action={
            <StatusChip variant={reviewCount > 0 ? 'warn' : isOfflineSqlite ? 'success' : 'info'}>
              {reviewCount > 0
                ? t('sync.needsReview')
                : isOfflineSqlite
                  ? t('ai.worksOffline')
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
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{lastSyncLabel}</span>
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
                divider={false}
                onClick={() => setQueueSheet('review')}
              />
            </div>

            {actionMsg && (
              <Banner variant={reviewCount > 0 ? 'warn' : 'info'}>{actionMsg}</Banner>
            )}

            <TechnicalDetails>
              <div>Network: <code>{syncSummary?.networkConnected ? syncSummary.networkType : 'Offline'}</code></div>
              <div>Synced total: <code>{syncSummary?.synced ?? 0}</code></div>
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
        title={queueSheet === 'pending' ? `${pendingCount} waiting` : `${reviewCount} need your review`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.5 }}>
            {queueSheet === 'pending'
              ? pendingCount > 0
                ? `${pendingCount} local update(s) are queued on this phone and will upload when you tap Sync now with server reachability.`
                : 'No pending local changes right now.'
              : reviewCount > 0
                ? `${syncSummary?.conflict ?? 0} conflict(s) and ${syncSummary?.failed ?? 0} failed item(s) need attention. Use Sync now after checking Settings › Advanced.`
                : 'No sync conflicts or errors.'}
          </p>
          {syncSummary?.lastError && <Banner variant="warn">{syncSummary.lastError}</Banner>}
        </div>
      </BottomSheet>
    </div>
  );
};
