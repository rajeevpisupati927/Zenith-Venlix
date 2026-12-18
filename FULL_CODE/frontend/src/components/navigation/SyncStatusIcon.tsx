import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Cloud, RefreshCw } from 'lucide-react';
import { SyncStatusSummary } from '../../types/domain';
import { t } from '../../i18n/strings';

interface SyncStatusIconProps {
  syncSummary?: SyncStatusSummary | null;
  syncing?: boolean;
  to: string;
}

export const SyncStatusIcon: React.FC<SyncStatusIconProps> = ({
  syncSummary,
  syncing = false,
  to,
}) => {
  const conflicts = (syncSummary?.conflict ?? 0) + (syncSummary?.failed ?? 0);
  const pending = syncSummary?.pending ?? 0;

  let srLabel = t('sync.synced');
  let title = t('sync.synced');
  let content: React.ReactNode = (
    <CheckCircle2
      size={20}
      strokeWidth={1.75}
      aria-hidden="true"
      style={{ color: 'var(--status-success-fg)' }}
    />
  );

  if (syncing) {
    srLabel = t('sync.syncing');
    title = t('sync.syncing');
    content = (
      <RefreshCw
        size={20}
        strokeWidth={1.75}
        aria-hidden="true"
        className="ss-spin"
        style={{ color: 'var(--status-info-fg)' }}
      />
    );
  } else if (conflicts > 0) {
    srLabel = t('sync.needsReview');
    title = syncSummary?.lastError || t('sync.needsReview');
    content = (
      <span className="ss-sync-icon-wrap" aria-hidden="true">
        <Cloud size={20} strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
        <span className="ss-sync-dot" />
      </span>
    );
  } else if (pending > 0) {
    srLabel = t('sync.pending', { count: pending });
    title = srLabel;
    content = (
      <span className="ss-sync-icon-wrap" aria-hidden="true">
        <Cloud size={20} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
        <span className="ss-sync-count">{pending > 99 ? '99+' : pending}</span>
      </span>
    );
  }

  return (
    <Link to={to} className="ss-header-icon-btn" aria-label={srLabel} title={title}>
      {content}
      <span className="ss-sr-only">{srLabel}</span>
    </Link>
  );
};
