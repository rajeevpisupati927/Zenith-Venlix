import React, { useMemo } from 'react';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { VisitItemOut } from '../../../types/domain';
import { t } from '../../../i18n/strings';
import { formatDay, formatTime } from '../../../utils/formatDate';
import { formatVisitName } from '../../../utils/visitNames';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  StatusBadge,
  StatusChip,
  TechnicalDetails,
} from '../../../components/common';

interface DueSectionProps {
  dueItems: VisitItemOut[];
  ashaId?: string;
  isOfflineSqlite: boolean;
  completingKey: string | null;
  completionError: string | null;
  onCompleteItem: (item: VisitItemOut) => Promise<void>;
}

export const DueSection: React.FC<DueSectionProps> = ({
  dueItems,
  ashaId,
  isOfflineSqlite,
  completingKey,
  completionError,
  onCompleteItem,
}) => {
  const { pendingItems, doneItems } = useMemo(() => {
    const pending: VisitItemOut[] = [];
    const done: VisitItemOut[] = [];
    for (const item of dueItems) {
      if (item.completed_at) done.push(item);
      else pending.push(item);
    }
    pending.sort((a, b) => a.priority - b.priority);
    return { pendingItems: pending, doneItems: done };
  }, [dueItems]);

  if (dueItems.length === 0) {
    return (
      <EmptyState
        title="No due visits in this household"
        description="No overdue, due now, or upcoming visits are scheduled here."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {completionError && (
        <ErrorState title="Visit update error" message={completionError} />
      )}

      {pendingItems.length === 0 ? (
        <EmptyState
          title="All scheduled visits done"
          description="Completed visits for this household are listed below."
        />
      ) : (
        <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="ss-divider-list">
            {pendingItems.map((item) => {
              const key = `${item.member_id}-${item.due_item}`;
              const edgeClass =
                item.priority === 1
                  ? 'ss-divider-row--edge-danger'
                  : item.priority === 2
                    ? 'ss-divider-row--edge-warn'
                    : '';
              const canComplete = isOfflineSqlite && ashaId === item.asha_id;

              return (
                <div key={key} className={`ss-divider-row ${edgeClass}`.trim()}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                    <div className="ss-card-title-row">
                      <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-heading)' }}>
                        {item.member_name}
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {formatVisitName(item.due_item)}
                        {item.due_date ? (
                          <span className="ss-date-nowrap"> · {formatDay(item.due_date)}</span>
                        ) : null}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <StatusBadge status={item.status} dueDate={item.due_date} />
                      {canComplete && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={completingKey === key}
                          onClick={() => void onCompleteItem(item)}
                          leftIcon={<CheckCircle2 size={16} strokeWidth={1.75} />}
                        >
                          {t('status.done')}
                        </Button>
                      )}
                    </div>
                  </div>

                  <TechnicalDetails>
                    <div>Member ID: <code>{item.member_id}</code></div>
                    <div>Protocol section: <code>{item.source_section}</code></div>
                    <div>Rule ID: <code>{item.rule_id}</code></div>
                    {item.due_date && <div>Raw due date: <code>{item.due_date}</code></div>}
                  </TechnicalDetails>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {doneItems.length > 0 && (
        <details className="ss-tech-details">
          <summary className="ss-tech-details-summary">
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" className="ss-tech-details-chevron" />
            <span>
              Completed ({doneItems.length})
            </span>
          </summary>
          <div className="ss-tech-details-body" style={{ paddingTop: 4 }}>
            <div className="ss-divider-list">
              {doneItems.map((item) => (
                <div key={`${item.member_id}-${item.due_item}`} className="ss-divider-row">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div className="ss-card-title-row">
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-heading)' }}>
                        {item.member_name} · {formatVisitName(item.due_item)}
                      </div>
                      {item.completed_at && (
                        <div className="ss-date-nowrap" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {formatDay(item.completed_at)} · {formatTime(item.completed_at)}
                        </div>
                      )}
                    </div>
                    <StatusChip variant="success">{t('status.done')}</StatusChip>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
