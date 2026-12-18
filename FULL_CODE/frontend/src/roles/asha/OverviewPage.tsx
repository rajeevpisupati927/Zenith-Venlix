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
import { humanize, t } from '../../i18n/strings';
import { formatDay } from '../../utils/formatDate';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ExpandableSection,
  LoadingSkeleton,
  StatCard,
  StatusBadge,
  StatusChip,
  TechnicalDetails,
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
      {/* Top Section: Page Title, Context & Primary Actions */}
      <Card
        padding={18}
        style={{
          borderTop: '3px solid var(--palette-deep-navy)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div className="ss-page-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 style={{ fontSize: 21, overflowWrap: 'break-word', wordBreak: 'normal' }}>
              {t('today.title')} · {visitsData?.asha.asha_name || user?.displayName}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              <span className="ss-date-nowrap">{formatDay(visitsData?.reference_date || operationalDate)}</span>
              {' · '}
              {villages.length > 0 ? villages.join(', ') : 'Assigned area'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              onClick={() => navigate('/asha/visits')}
              rightIcon={<ArrowRight size={15} />}
            >
              {t('today.openVisits')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/asha/assistant')}
              leftIcon={<BotMessageSquare size={15} style={{ color: 'var(--ai-accent)' }} />}
            >
              {t('today.askAi')}
            </Button>
          </div>
        </div>
        <TechnicalDetails>
          <div>ASHA ID: <code>{visitsData?.asha.asha_id || ashaId || 'ASHA_WORKER'}</code></div>
          <div>Operational date: <code>{visitsData?.reference_date || operationalDate}</code></div>
        </TechnicalDetails>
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
            label={t('today.assignedHouseholds')}
            value={householdsCount}
            subtitle={
              isDevelopmentFixture
                ? 'UI preview sample'
                : mode === 'offline_sqlite'
                  ? 'Available offline'
                  : 'Connected'
            }
            icon={<Home size={18} />}
            highlight="ocean"
            onClick={() => navigate('/asha/households')}
          />

          <StatCard
            label={t('today.pendingVisits')}
            value={pendingCount}
            subtitle="Scheduled follow-ups"
            icon={<ClipboardList size={18} />}
            highlight="cyan"
            onClick={() => navigate('/asha/visits')}
          />

          <StatCard
            label={t('today.urgentVisits')}
            value={priorityOneCount}
            subtitle="High-risk or urgent follow-ups"
            icon={<AlertTriangle size={18} />}
            highlight="navy"
            onClick={() => navigate('/asha/visits')}
          />

          <StatCard
            label={t('today.doneVisits')}
            value={
              visitsData?.completed_items_count !== undefined
                ? visitsData.completed_items_count
                : '—'
            }
            subtitle={
              visitsData?.completed_items_count !== undefined
                ? 'Saved on this phone'
                : 'Pending update'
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
              <h3 style={{ fontSize: 16 }}>{t('today.topScheduledVisits')}</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/asha/visits')}>
              {t('today.viewAll')}
            </Button>
          </div>

          {topVisits.length === 0 ? (
            <EmptyState
              title="No pending visits"
              description="No scheduled visits are due right now."
            />
          ) : (
            <div className="ss-divider-list">
              {topVisits.map((item) => {
                const edgeClass =
                  item.priority === 1
                    ? 'ss-divider-row--edge-danger'
                    : item.priority === 2
                      ? 'ss-divider-row--edge-warn'
                      : '';
                return (
                  <div
                    key={`${item.member_id}-${item.due_item}`}
                    className={`ss-divider-row ${edgeClass}`.trim()}
                  >
                    <div className="ss-card-title-row">
                      <div style={{ fontWeight: 700, fontSize: 14.5, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                        {item.member_name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {item.due_item} · {item.village} · House {item.house_no}
                      </div>
                    </div>
                    <div className="ss-chips-row">
                      <StatusBadge status={item.status} dueDate={item.due_date} />
                      {item.due_date && (
                        <span className="ss-date-nowrap" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {formatDay(item.due_date)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Health & Escalation Alerts */}
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ss-section-header">
            <div className="ss-section-title-group">
              <AlertTriangle size={18} style={{ color: 'var(--status-error-text)', flexShrink: 0 }} />
              <h3 style={{ fontSize: 16 }}>{t('today.alertsTitle')}</h3>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/asha/alerts')}>
              {t('today.openAlerts')}
            </Button>
          </div>

          {openAlerts.length === 0 ? (
            <EmptyState
              title="No active alerts"
              description={
                alertsNote ||
                'Alerts will appear here if a danger sign or urgent referral is recorded.'
              }
            />
          ) : (
            <div className="ss-divider-list">
              {openAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="ss-divider-row ss-divider-row--edge-danger"
                >
                  <div className="ss-card-title-row">
                    <strong style={{ fontSize: 14, color: 'var(--text-heading)', overflowWrap: 'break-word', wordBreak: 'normal' }}>
                      {alert.title}
                    </strong>
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {alert.member_name} · {alert.village}
                    </p>
                  </div>
                  <div className="ss-chips-row">
                    <StatusChip variant={alert.severity === 'critical' ? 'danger' : 'warn'}>
                      {humanize(alert.severity)}
                    </StatusChip>
                  </div>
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
          title={t('today.scheduleBreakdown')}
          subtitle="Counts by priority and schedule window"
          icon={<BarChart3 size={17} />}
          badge={<StatusChip variant="neutral">{visitsData.total_items} total</StatusChip>}
        >
          <div className="ss-kv-grid">
            <div>
              <div className="ss-kv-label">{t('status.urgent')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['1'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">{t('status.due')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['2'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">{t('status.thisWeek')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_priority['3'] ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">{t('status.overdue')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.overdue ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">{t('status.dueNow')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.due_today ?? 0}</div>
            </div>
            <div>
              <div className="ss-kv-label">{t('status.thisWeek')}</div>
              <div className="ss-kv-value">{visitsData.summary_by_status.due_this_week ?? 0}</div>
            </div>
          </div>
        </ExpandableSection>
      )}
    </div>
  );
};
