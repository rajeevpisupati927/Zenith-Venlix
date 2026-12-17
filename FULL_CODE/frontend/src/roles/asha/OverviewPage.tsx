import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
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
  ExpandableSection,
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
  const villages = visitsData?.asha.villages || user?.assignedVillages || [];

  return (
    <div className="ss-page-stack">
      {/* Top Section: ASHA Profile / Welcome Card */}
      <Card
        padding={20}
        style={{
          borderTop: '3px solid var(--palette-deep-navy)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
              <span className="ss-badge ss-badge-info">
                {visitsData?.asha.asha_id || ashaId || 'ASHA_WORKER'}
              </span>
              <span className="ss-badge ss-badge-neutral">
                {visitsData?.reference_date || operationalDate}
              </span>
            </div>
            <h2
              style={{
                fontSize: 21,
                lineHeight: 1.25,
                wordBreak: 'normal',
                overflowWrap: 'break-word',
              }}
            >
              Welcome, {visitsData?.asha.asha_name || user?.displayName}
            </h2>
            <p
              style={{
                fontSize: 13.5,
                color: 'var(--text-secondary)',
                marginTop: 6,
                overflowWrap: 'break-word',
              }}
            >
              Assigned Villages:{' '}
              {villages.length > 0 ? villages.join(', ') : 'Not loaded'}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              alignItems: 'center',
              flexShrink: 0,
              maxWidth: '100%',
            }}
          >
            <Button
              size="sm"
              onClick={() => navigate('/asha/visits')}
              rightIcon={<ArrowRight size={15} />}
            >
              Open Visit List
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/asha/assistant')}
              leftIcon={<BotMessageSquare size={15} style={{ color: 'var(--ai-accent)' }} />}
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

      {/* Primary Section: Key Statistics */}
      {loading ? (
        <LoadingSkeleton rows={2} height={106} />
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
                : 'Completion write API pending'
            }
            icon={<CheckCircle2 size={18} />}
            highlight="neutral"
            onClick={() => navigate('/asha/visits')}
          />
        </div>
      )}

      {/* Secondary Section: Critical Alerts & Top Upcoming Visits */}
      <div className="ss-grid ss-grid-2">
        {/* Top Scheduled Visits */}
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ss-section-header">
            <div className="ss-section-title-group">
              <Activity size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, overflowWrap: 'anywhere' }}>
                      {item.member_name}
                    </div>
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

        {/* Health & Escalation Alerts */}
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ss-section-header">
            <div className="ss-section-title-group">
              <AlertTriangle size={18} style={{ color: 'var(--status-error-text)', flexShrink: 0 }} />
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {openAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="ss-neu-inset"
                  style={{
                    padding: '10px 12px',
                    borderLeft: '4px solid var(--status-error-solid-bg)',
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

      {/* Expandable Section: Detailed Priority & Status Breakdown */}
      {visitsData && (
        <ExpandableSection
          variant="card"
          title="Priority & Schedule Breakdown"
          subtitle="Distribution across P1/P2/P3 and Overdue/Today/This-Week windows"
          icon={<BarChart3 size={17} />}
          badge={<span className="ss-badge ss-badge-neutral">{visitsData.total_items} total</span>}
        >
          <div className="ss-kv-grid">
            <div>
              <div className="ss-kv-label">Priority 1 (High Risk)</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['1'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">Priority 2 (Routine)</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['2'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">Priority 3 (This Week)</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['3'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">Overdue</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.overdue ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">Due Today</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.due_today ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">Due This Week</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.due_this_week ?? 0}</div>
            </div>
          </div>
        </ExpandableSection>
      )}
    </div>
  );
};
