import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity,
  Database,
  LogOut,
  Palette,
  RefreshCw,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import {
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
} from '../../services/api/apiConfig';
import { VIS_EVALUATION_DATE_ISO } from '../../data_engine/config';
import { setDevOperationalDateOverride } from '../../utils/operationalDate';
import { dataService } from '../../services/data/dataService';
import { DataHealthOut, OfflinePackageStatusOut } from '../../types/domain';
import { humanize, t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import {
  Banner,
  Button,
  Card,
  ExpandableSection,
  Input,
  StatusChip,
  TechnicalDetails,
  ThemeToggle,
} from '../../components/common';
import { useTheme } from '../../theme/ThemeProvider';

export const ProfilePage: React.FC = () => {
  const { session, user, logout } = useAuth();
  const { mode, setMode, isDevRuntime, isOfflineSqlite } = useDataMode();
  const { operationalDate, isDevOverride } = useOperationalDate();
  const { summary: syncSummary, syncing, triggerSync, refresh: refreshSync } = useSyncStatus();
  const { preference, resolvedTheme } = useTheme();
  const location = useLocation();

  useEffect(() => {
    if (location.hash === '#sync' && typeof document !== 'undefined') {
      const el = document.getElementById('sync');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const [healthStatus, setHealthStatus] = useState<{
    checking: boolean;
    result?: DataHealthOut;
    error?: string;
  }>({ checking: false });
  const [pkgStatus, setPkgStatus] = useState<OfflinePackageStatusOut | null>(null);
  const [dataUrlInput, setDataUrlInput] = useState(() => getDataApiBaseUrl());
  const [aiUrlInput, setAiUrlInput] = useState(() => getAiApiBaseUrl());
  const [urlsSavedMsg, setUrlsSavedMsg] = useState<string | null>(null);
  const [syncActionMsg, setSyncActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOfflineSqlite) {
      setPkgStatus(null);
      return;
    }
    let active = true;
    void dataService
      .getPackageStatus()
      .then((res) => {
        if (active) setPkgStatus(res);
      })
      .catch(() => {
        if (active) setPkgStatus(null);
      });
    return () => {
      active = false;
    };
  }, [isOfflineSqlite, operationalDate]);

  const checkLiveDataHealth = async () => {
    setHealthStatus({ checking: true });
    try {
      const res = await dataService.getHealth();
      setHealthStatus({ checking: false, result: res });
    } catch (err) {
      setHealthStatus({
        checking: false,
        error: err instanceof Error ? err.message : 'Unable to reach data API health endpoint.',
      });
    }
  };

  const hasSyncAttention = Boolean(
    syncSummary && (syncSummary.conflict > 0 || syncSummary.failed > 0),
  );

  return (
    <div className="ss-page-stack">
      {/* Top Section: Header & Status */}
      <div className="ss-page-header">
        <div>
          <h2 style={{ fontSize: 20 }}>{t('nav.profile')}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
            Worker details, theme preferences, and sync controls.
          </p>
        </div>
        <StatusChip variant="info">{humanize(user?.role || 'ASHA_WORKER')}</StatusChip>
      </div>

      {/* Primary Section: Clean Profile Summary Card */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 'var(--radius-control)',
                background: 'var(--accent-gradient)',
                color: 'var(--text-on-brand)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <UserCheck size={20} strokeWidth={1.75} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 17, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                {user?.displayName}
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                {session?.source === 'offline_sqlite'
                  ? 'Signed in offline on this phone'
                  : user?.isDevelopmentPreview
                    ? 'Development preview session'
                    : 'Signed in'}
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void logout()}
            leftIcon={<LogOut size={15} />}
          >
            Sign out
          </Button>
        </div>

        <div className="ss-inner-section">
          <div className="ss-kv-grid">
            <div>
              <div className="ss-kv-label">Role</div>
              <div className="ss-kv-value">{humanize(user?.role || 'ASHA_WORKER')}</div>
            </div>
            <div>
              <div className="ss-kv-label">Assigned villages</div>
              <div className="ss-kv-value">
                {user?.assignedVillages?.join(', ') || 'Pending backend profile'}
              </div>
            </div>
          </div>
        </div>

        <TechnicalDetails label="Session & role details">
          <div>Identifier: <code>{user?.identifier}</code></div>
          <div>Role code: <code>{user?.role}</code></div>
          <div>ASHA ID: <code>{user?.ashaId || 'Not assigned'}</code></div>
          <div>
            Session issued:{' '}
            <code>{session?.issuedAt ? session.issuedAt : 'Active session'}</code>
          </div>
          {session?.expiresAt && (
            <div>
              Session expires: <code>{session.expiresAt}</code>
            </div>
          )}
          <div>
            Frontend role routing is for UI organization only; authorization is enforced by backend services.
          </div>
        </TechnicalDetails>
      </Card>

      {/* Secondary Section: Appearance & Theme */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="ss-section-header">
          <div className="ss-section-title-group">
            <Palette size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div>
              <h3 style={{ fontSize: 16 }}>Appearance & Theme</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                Active preference: <strong>{preference}</strong> ({resolvedTheme} active)
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </Card>

      {/* Compact Offline SQLite & Sync Overview + Progressive Disclosure */}
      <div id="sync" style={{ scrollMarginTop: 72 }}>
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="ss-section-header">
          <div className="ss-section-title-group">
            <Database size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div>
              <h3 style={{ fontSize: 16 }}>
                {isOfflineSqlite ? t('more.syncTitle') : 'Data & AI connection'}
              </h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {isOfflineSqlite
                  ? t('sync.local')
                  : 'Connected to backend endpoints.'}
              </p>
            </div>
          </div>

          <StatusChip variant={isOfflineSqlite ? 'success' : 'info'}>
            {isOfflineSqlite ? t('ai.worksOffline') : mode === 'dev_mock' ? t('ai.badgePreview') : 'Connected'}
          </StatusChip>
        </div>

        {/* Always-visible compact summary row */}
        <div className="ss-inner-section">
          <div className="ss-kv-grid">
            <div>
              <div className="ss-kv-label">Mode</div>
              <div className="ss-kv-value">
                {isOfflineSqlite ? t('ai.worksOffline') : mode === 'dev_mock' ? t('ai.badgePreview') : 'Live'}
              </div>
            </div>
            {isOfflineSqlite && (
              <div>
                <div className="ss-kv-label">Local data check</div>
                <div className="ss-kv-value">
                  {pkgStatus ? (
                    <StatusChip variant={pkgStatus.integrity_ok ? 'success' : 'danger'}>
                      {pkgStatus.integrity_ok ? 'Checked' : t('sync.needsReview')}
                    </StatusChip>
                  ) : (
                    'Checking...'
                  )}
                </div>
              </div>
            )}
            {isOfflineSqlite && syncSummary && (
              <>
                <div>
                  <div className="ss-kv-label">{t('sync.waiting')}</div>
                  <div className="ss-kv-value">
                    <StatusChip variant={syncSummary.pending > 0 ? 'warn' : 'success'}>
                      {syncSummary.pending > 0
                        ? t('sync.pending', { count: syncSummary.pending })
                        : t('sync.synced')}
                    </StatusChip>
                  </div>
                </div>
                <div>
                  <div className="ss-kv-label">Last sync</div>
                  <div className="ss-kv-value">
                    {syncSummary.lastSuccessfulSyncAt ? (
                      <span className="ss-date-nowrap">
                        {formatDay(syncSummary.lastSuccessfulSyncAt)} · {formatTime(syncSummary.lastSuccessfulSyncAt)}
                      </span>
                    ) : (
                      'Not synced yet'
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Never hide sync errors or conflicts */}
        {hasSyncAttention && syncSummary && (
          <Banner variant="warn">
            <strong>{t('sync.needsReview')}:</strong> {syncSummary.failed} failed,{' '}
            {syncSummary.conflict} conflict{syncSummary.conflict === 1 ? '' : 's'}.
            {syncSummary.lastError ? ` ${syncSummary.lastError}` : ''}
          </Banner>
        )}

        {/* Technical Details Fold for database checksums, versions & counts */}
        {isOfflineSqlite && pkgStatus && (
          <TechnicalDetails label="Database technical details">
            <div>Operational date: <code className="ss-date-nowrap">{pkgStatus.last_evaluated_date || operationalDate}</code></div>
            <div>Package version: <code>v{pkgStatus.package_version}</code> ({pkgStatus.reference_date})</div>
            <div>Schema version: <code>v{pkgStatus.schema_version}</code></div>
            <div>
              Counts: {pkgStatus.counts.households} households · {pkgStatus.counts.members} members ·{' '}
              {pkgStatus.counts.visits} visits
            </div>
            <div>Source checksum: <code>{pkgStatus.source_checksum}</code></div>
            {syncSummary?.lastSuccessfulSyncAt && (
              <div>Last synced timestamp: <code>{syncSummary.lastSuccessfulSyncAt}</code></div>
            )}
          </TechnicalDetails>
        )}

        {/* Expandable 2: Sync Configuration */}
        <ExpandableSection
          title="Sync Configuration"
          subtitle={
            mode === 'live_api'
              ? 'Backend Data & AI server URLs'
              : 'Backend sync URL, network status, and manual sync'
          }
          icon={<RefreshCw size={16} />}
          defaultExpanded={hasSyncAttention || mode === 'live_api'}
          badge={
            syncSummary && hasSyncAttention ? (
              <span className="ss-badge ss-badge-error">Action Needed</span>
            ) : undefined
          }
        >
          {mode === 'live_api' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  setRuntimeApiUrls({ dataBaseUrl: dataUrlInput, aiBaseUrl: aiUrlInput });
                  setUrlsSavedMsg('Saved local backend URLs for this device.');
                } catch (err) {
                  setUrlsSavedMsg(err instanceof Error ? err.message : 'Untrusted URL.');
                }
              }}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 10,
              }}
            >
              <Input
                label="Data Engine Base URL"
                placeholder="http://192.168.x.x:8001"
                value={dataUrlInput}
                onChange={(e) => setDataUrlInput(e.target.value)}
              />
              <Input
                label="AI Service Base URL"
                placeholder="http://192.168.x.x:8000"
                value={aiUrlInput}
                onChange={(e) => setAiUrlInput(e.target.value)}
              />
              <div
                style={{
                  gridColumn: '1 / -1',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <Button type="submit" size="sm" variant="secondary">
                  Save Server URLs
                </Button>
                {urlsSavedMsg && (
                  <span style={{ fontSize: 12.5, color: 'var(--text-heading)' }}>
                    {urlsSavedMsg}
                  </span>
                )}
              </div>
            </form>
          ) : isOfflineSqlite && syncSummary ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ss-kv-grid">
                <div>
                  <div className="ss-kv-label">Network Status</div>
                  <div className="ss-kv-value">
                    {syncSummary.networkConnected ? syncSummary.networkType : 'Offline'}
                  </div>
                </div>
                <div>
                  <div className="ss-kv-label">Failed Count</div>
                  <div className="ss-kv-value">{syncSummary.failed}</div>
                </div>
                <div>
                  <div className="ss-kv-label">Conflict Count</div>
                  <div className="ss-kv-value">{syncSummary.conflict}</div>
                </div>
                <div>
                  <div className="ss-kv-label">Synced Total</div>
                  <div className="ss-kv-value">{syncSummary.synced}</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <Input
                    label="Trusted Sync Backend URL"
                    placeholder="http://192.168.x.x:8001"
                    value={dataUrlInput}
                    onChange={(e) => setDataUrlInput(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    try {
                      setRuntimeApiUrls({ dataBaseUrl: dataUrlInput });
                      setSyncActionMsg('Saved trusted sync URL.');
                      void refreshSync();
                    } catch (err) {
                      setSyncActionMsg(err instanceof Error ? err.message : 'Untrusted URL.');
                    }
                  }}
                >
                  Save URL
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={syncing}
                  leftIcon={<RefreshCw size={14} />}
                  onClick={async () => {
                    try {
                      setRuntimeApiUrls({ dataBaseUrl: dataUrlInput });
                    } catch (err) {
                      setSyncActionMsg(err instanceof Error ? err.message : 'Untrusted URL.');
                      return;
                    }
                    setSyncActionMsg(null);
                    const out = await triggerSync(true);
                    if (!out) return;
                    if (out.batchResponse) {
                      const b = out.batchResponse;
                      setSyncActionMsg(
                        `Sync finished: ${b.accepted_count} accepted, ${b.duplicate_count} duplicate, ${b.conflict_count} conflict, ${b.rejected_count} rejected.`,
                      );
                    } else if (out.summary.lastError) {
                      setSyncActionMsg(out.summary.lastError);
                    } else {
                      setSyncActionMsg('No pending local updates to sync.');
                    }
                  }}
                >
                  Sync Now
                </Button>
              </div>

              {(syncActionMsg || syncSummary.lastError) && (
                <div
                  role="status"
                  style={{
                    fontSize: 12.5,
                    fontWeight: hasSyncAttention ? 600 : 400,
                    color: hasSyncAttention ? 'var(--status-error-text)' : 'var(--text-secondary)',
                  }}
                >
                  {syncActionMsg || syncSummary.lastError}
                </div>
              )}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Development fixture mode is active; sync queue runs when Offline SQLite mode is active.
            </p>
          )}
        </ExpandableSection>

        {/* Expandable 3: Diagnostics & Developer Controls */}
        <ExpandableSection
          title="Diagnostics & Data Source Controls"
          subtitle="Health verification and development runtime options"
          icon={<Wrench size={16} />}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={healthStatus.checking}
                onClick={() => void checkLiveDataHealth()}
                leftIcon={<Activity size={14} />}
              >
                {isOfflineSqlite ? 'Verify Local SQLite Health' : 'Test Data Health Endpoint'}
              </Button>
            </div>

            {healthStatus.result && (
              <div className="ss-neu-inset" style={{ padding: 12, fontSize: 13 }}>
                <strong>Service Health:</strong> {healthStatus.result.status} (
                {healthStatus.result.service}) · Reference Date:{' '}
                {healthStatus.result.reference_date} · Households:{' '}
                {healthStatus.result.counts.households}, Visit Items:{' '}
                {healthStatus.result.counts.visit_list_items}
              </div>
            )}

            {healthStatus.error && (
              <div
                role="alert"
                className="ss-neu-inset"
                style={{
                  padding: 12,
                  fontSize: 13,
                  borderColor: 'var(--status-error-border)',
                  background: 'var(--status-error-bg)',
                  color: 'var(--status-error-text)',
                }}
              >
                <strong>Health Check Error:</strong> {healthStatus.error}
              </div>
            )}

            {isDevRuntime && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Development Adapter Mode
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant={mode === 'offline_sqlite' ? 'primary' : 'secondary'}
                    onClick={() => setMode('offline_sqlite')}
                  >
                    Use Offline SQLite
                  </Button>
                  <Button
                    size="sm"
                    variant={mode === 'dev_mock' ? 'primary' : 'secondary'}
                    onClick={() => setMode('dev_mock')}
                  >
                    Use Development Fixtures
                  </Button>
                  <Button
                    size="sm"
                    variant={mode === 'live_api' ? 'primary' : 'secondary'}
                    onClick={() => setMode('live_api')}
                  >
                    Use Live Backend APIs
                  </Button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant={!isDevOverride ? 'primary' : 'secondary'}
                    onClick={() => setDevOperationalDateOverride(null)}
                  >
                    Use Device Local Date
                  </Button>
                  <Button
                    size="sm"
                    variant={isDevOverride ? 'primary' : 'secondary'}
                    onClick={() => setDevOperationalDateOverride(VIS_EVALUATION_DATE_ISO)}
                  >
                    Dev Override: VIS Eval Date ({VIS_EVALUATION_DATE_ISO})
                  </Button>
                </div>
              </div>
            )}
          </div>
        </ExpandableSection>
      </Card>
      </div>
    </div>
  );
};
