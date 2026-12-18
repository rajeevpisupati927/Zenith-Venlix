import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { dataService } from '../../services/data/dataService';
import { offlineDataService } from '../../storage/offlineDataService';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { t } from '../../i18n/strings';
import { buildCompactReferralSms } from '../../utils/referralSms';
import { Card, EmptyState, ErrorState, Skeleton } from '../../components/common';
import { AlertCard } from '../../components/alerts/AlertCard';

type AlertFilterKey = 'open' | 'acknowledged' | 'all';

export const AlertsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { mode } = useDataMode();

  const [alerts, setAlerts] = useState<EscalationAlertItem[]>([]);
  const [note, setNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AlertFilterKey>('open');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    dataService
      .getEscalationAlerts(user?.ashaId)
      .then((res) => {
        if (active) {
          setAlerts(res.items);
          setNote(res.note);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load alerts.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.ashaId, mode]);

  const handleStatusChange = async (id: string, nextStatus: AlertStatus) => {
    setActionError(null);
    const targetAlert = alerts.find((a) => a.id === id);
    if (!targetAlert) return;

    if (mode === 'offline_sqlite' && user?.ashaId) {
      try {
        const res = await dataService.updateAlertStatus({
          alert: targetAlert,
          ashaId: user.ashaId,
          nextStatus,
        });
        if (nextStatus === 'referred') {
          const smsBody = buildCompactReferralSms({
            sectionIds: targetAlert.source_section ? [targetAlert.source_section] : undefined,
            ashaId: user.ashaId,
            village: targetAlert.village,
            memberId: targetAlert.member_id,
            summaryHint: targetAlert.title,
          });
          await offlineDataService
            .queueReferralSms({
              sourceType: 'high_risk_alert',
              sourceRefId: targetAlert.id,
              ashaId: user.ashaId,
              householdId: targetAlert.household_id ?? null,
              memberId: targetAlert.member_id ?? null,
              sectionIds: targetAlert.source_section ? [targetAlert.source_section] : [],
              smsBody,
            })
            .catch(() => {
              // Non-blocking best-effort local SMS outbox persistence
            });
        }
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, status: res.status, recorded_at: res.updated_at } : a,
          ),
        );
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Unable to update alert status.',
        );
      }
      return;
    }

    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)),
    );
  };

  const visibleAlerts =
    statusFilter === 'all' ? alerts : alerts.filter((a) => a.status === statusFilter);

  const filterChips: { key: AlertFilterKey; label: string }[] = [
    { key: 'open', label: t('alerts.needsAction') },
    { key: 'acknowledged', label: t('status.seen') },
    { key: 'all', label: t('alerts.allFilter') },
  ];

  return (
    <div className="ss-page-stack">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-secondary)' }}>
          {t('alerts.headerSubtitle')}
        </p>

        <div role="tablist" aria-label="Filter alerts" className="ss-chips-row">
          {filterChips.map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(chip.key)}
                className={`ss-btn ss-btn-sm ${active ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading && <Skeleton variant="row" count={3} height={68} />}
      {!loading && error && <ErrorState message={error} />}
      {actionError && <ErrorState title="Alert update failed" message={actionError} />}

      {!loading && !error && visibleAlerts.length === 0 && (
        <EmptyState
          icon={<CheckCircle2 size={20} strokeWidth={1.75} />}
          title={
            statusFilter === 'open'
              ? 'No alerts need action right now'
              : 'No alerts in this view'
          }
          description={note}
        />
      )}

      {!loading && !error && visibleAlerts.length > 0 && (
        <Card padding={0} className="ss-list-card">
          {visibleAlerts.map((alert, idx) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              ashaId={user?.ashaId}
              divider={idx < visibleAlerts.length - 1}
              onStatusChange={handleStatusChange}
              onOpenHousehold={(hhId) => navigate(`/asha/households/${hhId}`)}
            />
          ))}
        </Card>
      )}
    </div>
  );
};
