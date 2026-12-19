import React from 'react';
import { MapPinned, Palette, RefreshCw, User } from 'lucide-react';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { t } from '../../i18n/strings';
import { Card, ListRow, SectionHeader, StatusChip, ThemeToggle } from '../../components/common';
import { SupervisorQuizSummaryCard } from '../../features/quiz/SupervisorQuizSummaryCard';

export const MorePage: React.FC = () => {
  const { summary: syncSummary } = useSyncStatus();
  const { operationalDate } = useOperationalDate();
  const pending = syncSummary?.pending ?? 0;
  const conflicts = (syncSummary?.conflict ?? 0) + (syncSummary?.failed ?? 0);

  const syncTrailing =
    conflicts > 0 ? (
      <StatusChip variant="warn" dot>
        {t('sync.needsReview')}
      </StatusChip>
    ) : pending > 0 ? (
      <StatusChip variant="neutral">{pending}</StatusChip>
    ) : (
      <StatusChip variant="success">{t('sync.synced')}</StatusChip>
    );

  return (
    <div className="ss-page-stack">
      <SectionHeader title={t('more.title')} />

      <Card padding={0} className="ss-list-card">
        <ListRow
          to="/asha/field-maps"
          leading={<MapPinned size={20} strokeWidth={1.75} />}
          title={t('more.mapTitle')}
          subtitle={t('more.mapSubtitle')}
          showChevron
        />
        <ListRow
          to="/asha/profile#sync"
          leading={<RefreshCw size={20} strokeWidth={1.75} />}
          title={t('more.syncTitle')}
          subtitle={t('more.syncSubtitle')}
          trailing={syncTrailing}
          showChevron
        />
        <ListRow
          to="/asha/profile"
          leading={<User size={20} strokeWidth={1.75} />}
          title={t('more.profileTitle')}
          subtitle={t('more.profileSubtitle')}
          showChevron
          divider={false}
        />
      </Card>

      <Card padding={0} className="ss-list-card">
        <div className="ss-appearance-row">
          <div className="ss-appearance-meta">
            <span className="ss-list-row-leading" aria-hidden="true">
              <Palette size={20} strokeWidth={1.75} />
            </span>
            <div className="ss-list-row-body">
              <span className="ss-list-row-title">{t('more.appearanceTitle')}</span>
              <span className="ss-list-row-subtitle">{t('more.appearanceSubtitle')}</span>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </Card>

      <SupervisorQuizSummaryCard today={operationalDate} />
    </div>
  );
};
