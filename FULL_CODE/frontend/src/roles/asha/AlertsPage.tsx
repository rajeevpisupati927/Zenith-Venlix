import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ShieldBan } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { dataService } from '../../services/data/dataService';
import { DEV_REFUSAL_EXAMPLES } from '../../mocks/development/alertsAndRefusalData';
import { AlertStatus, EscalationAlertItem } from '../../types/domain';
import { Card, EmptyState, ErrorState, LoadingSkeleton } from '../../components/common';
import { AlertCard } from '../../components/alerts/AlertCard';
import { RefusalCard } from '../../components/alerts/RefusalCard';

export const AlertsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { mode, isDevelopmentFixture } = useDataMode();

  const [alerts, setAlerts] = useState<EscalationAlertItem[]>([]);
  const [note, setNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');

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
        setAlerts((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, status: res.status, recorded_at: res.updated_at } : a,
          ),
        );
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Unable to persist alert acknowledgement.',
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Section 1: Escalation Alerts */}
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={20} style={{ color: 'var(--text-heading)' }} />
            <div>
              <h2 style={{ fontSize: 18 }}>Escalation Alerts</h2>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                {note || 'Danger-sign referrals and escalation notifications.'}
              </p>
            </div>
          </div>

          <select
            aria-label="Filter alerts by status"
            className="ss-input"
            style={{ width: 'auto', minWidth: 160 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="referred">Referred</option>
          </select>
        </div>
      </Card>

      {loading && <LoadingSkeleton rows={3} height={130} />}
      {!loading && error && <ErrorState message={error} />}
      {actionError && <ErrorState title="Alert update failed" message={actionError} />}

      {!loading && !error && visibleAlerts.length === 0 && (
        <EmptyState
          title="No escalation alerts to display"
          description={
            note ||
            'No escalation alerts are available. Live danger-sign escalation is triggered via Akhil’s AI backend (/v1/ask).'
          }
        />
      )}

      {!loading && !error && visibleAlerts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {visibleAlerts.map((alert) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              onStatusChange={handleStatusChange}
              onOpenHousehold={(hhId) => navigate(`/asha/households/${hhId}`)}
            />
          ))}
        </div>
      )}

      {/* Section 2: Refusal Cards */}
      <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldBan size={20} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h2 style={{ fontSize: 18 }}>Out-of-Scope Refusal Cards</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
              Displays backend refusal / redirect metadata when an inquiry falls outside protocol
              scope. No refusal rules are computed on the frontend.
            </p>
          </div>
        </div>

        {isDevelopmentFixture ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {DEV_REFUSAL_EXAMPLES.map((refusal) => (
              <RefusalCard key={refusal.id} data={refusal} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Live refusal cards appear in AI Assistant"
            description="When POST /v1/ask returns refused: true, the assistant renders a RefusalCard directly in the conversation."
          />
        )}
      </Card>
    </div>
  );
};
