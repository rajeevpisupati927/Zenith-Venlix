import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BotMessageSquare,
  CheckCircle2,
  ClipboardList,
  Home,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useVisits } from '../../hooks/useVisits';
import { useHouseholds } from '../../hooks/useHouseholds';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { dataService } from '../../services/data/dataService';
import { EscalationAlertItem } from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PriorityBadge,
  StatCard,
  StatusBadge,
} from '../../components/common';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { mode, isDevelopmentFixture } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const ashaId = user?.ashaId;

  const { data: visitsData, loading: visitsLoading, error: visitsError, refetch: refetchVisits } =
    useVisits(ashaId);
  const { data: hhData, loading: hhLoading } = useHouseholds({ ashaId });

  const [alerts, setAlerts] = useState<EscalationAlertItem[]>([]);
  const [alertsNote, setAlertsNote] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    dataService
      .getEscalationAlerts(ashaId)
      .then((res) => {
        if (active) {
          setAlerts(res.items);
          setAlertsNote(res.note);
        }
      })
      .catch(() => {
        if (active) setAlerts([]);
      });
    return () => {
      active = false;
    };
  }, [ashaId, mode, operationalDate]);

  const loading = visitsLoading || hhLoading;
  const pendingCount = visitsData?.total_items ?? 0;
  const priorityOneCount = visitsData?.summary_by_priority?.['1'] ?? 0;
  const householdsCount = hhData?.total ?? visitsData?.asha.households_count ?? 0;
  const topVisits = visitsData?.items.slice(0, 4) ?? [];
  const openAlerts = alerts.filter((a) => a.status === 'open');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Welcome Banner */}
      <Card
        padding={22}
        style={{
          background: 'var(--accent-gradient)',
          color: 'var(--text-on-brand)',
          border: 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ fontSize: 12.5, opacity: 0.85, fontWeight: 600 }}>
              ASHA WORKER WORKSPACE · {visitsData?.asha.asha_id || ashaId}
            </div>
            <h2 style={{ fontSize: 22, color: 'var(--text-on-brand)', marginTop: 4 }}>
              Welcome, {visitsData?.asha.asha_name || user?.displayName}
            </h2>
            <p style={{ fontSize: 13.5, opacity: 0.9, marginTop: 6 }}>
              Assigned Villages:{' '}
              {(visitsData?.asha.villages || user?.assignedVillages || ['Not loaded']).join(', ')} ·
              Date: {visitsData?.reference_date || operationalDate}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              onClick={() => navigate('/asha/visits')}
              rightIcon={<ArrowRight size={15} />}
            >
              Open Visit List
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate('/asha/assistant')}
              leftIcon={<BotMessageSquare size={15} />}
            >
              AI Assistant
            </Button>
          </div>
        </div>
      </Card>

      {visitsError && (
        <ErrorState
          title="Unable to load live overview metrics"
          message={visitsError}
          onRetry={() => void refetchVisits()}
        />
      )}

      {/* Stat Cards */}
      {loading ? (
        <LoadingSkeleton rows={2} height={110} />
      ) : (
        <div className="ss-grid ss-grid-stats">
          <StatCard
            label="Assigned Households"
            value={householdsCount}
            subtitle={
              isDevelopmentFixture
                ? 'Development fixture count'
                : mode === 'offline_sqlite'
                  ? 'Stored in local SQLite'
                  : 'From /v1/data/households'
            }
            icon={<Home size={18} />}
            highlight="ocean"
            onClick={() => navigate('/asha/households')}
          />

          <StatCard
            label="Pending Visits"
            value={pendingCount}
            subtitle={`${visitsData?.unique_members_due ?? 0} unique members due`}
            icon={<ClipboardList size={18} />}
            highlight="cyan"
            onClick={() => navigate('/asha/visits')}
          />

          <StatCard
            label="Priority 1 Visits"
            value={priorityOneCount}
            subtitle="High-risk or urgent follow-ups"
            icon={<AlertTriangle size={18} />}
            highlight="navy"
            onClick={() => navigate('/asha/visits')}
          />

          <StatCard
            label="Completed Visits"
            value={
              visitsData?.completed_items_count !== undefined
                ? visitsData.completed_items_count
                : '—'
            }
            subtitle={
              visitsData?.completed_items_count !== undefined
                ? 'Persisted in local SQLite'
                : 'Visit completion write API not yet implemented'
            }
            icon={<CheckCircle2 size={18} />}
            highlight="neutral"
            onClick={() => navigate('/asha/visits')}
          />
        </div>
      )}

      {/* Recent Activity & Health Alerts */}
      <div className="ss-grid ss-grid-2">
        {/* Recent / Priority Visit Activity */}
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={18} style={{ color: 'var(--accent-primary)' }} />
              <h3 style={{ fontSize: 16 }}>Top Scheduled Visits</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/asha/visits')}>
              View All
            </Button>
          </div>

          {topVisits.length === 0 ? (
            <EmptyState
              title="No pending visits"
              description="No scheduled visit items were returned for this ASHA worker."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {topVisits.map((item) => (
                <div
                  key={`${item.member_id}-${item.due_item}`}
                  className="ss-neu-inset"
                  style={{
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{item.member_name}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {item.due_item} · {item.village} ({item.house_no})
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <PriorityBadge priority={item.priority} highRisk={item.is_high_risk} />
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Health Alerts */}
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={18} style={{ color: 'var(--text-heading)' }} />
              <h3 style={{ fontSize: 16 }}>Health & Escalation Alerts</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/asha/alerts')}>
              Open Alerts
            </Button>
          </div>

          {openAlerts.length === 0 ? (
            <EmptyState
              title="No active backend alerts"
              description={
                alertsNote ||
                'Escalation alerts will appear here when connected to the backend AI/escalation endpoints.'
              }
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {openAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="ss-neu-inset"
                  style={{
                    padding: '11px 13px',
                    borderLeft: '4px solid var(--priority-1-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13.5, color: 'var(--text-heading)' }}>
                      {alert.title}
                    </strong>
                    <span className="ss-badge ss-badge-p1">{alert.severity.toUpperCase()}</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {alert.member_name} · {alert.village}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
