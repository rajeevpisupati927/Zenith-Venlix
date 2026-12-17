import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  HardDrive,
  LogOut,
  Palette,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import {
  API_CONFIG,
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
  validateTrustedBackendUrl,
} from '../../services/api/apiConfig';
import { VIS_EVALUATION_DATE_ISO } from '../../data_engine/config';
import { setDevOperationalDateOverride } from '../../utils/operationalDate';
import { dataService } from '../../services/data/dataService';
import { DataHealthOut, OfflinePackageStatusOut } from '../../types/domain';
import { Button, Card, ExpandableSection, Input, Modal, ThemeToggle } from '../../components/common';
import { useTheme } from '../../theme/ThemeProvider';

export const ProfilePage: React.FC = () => {
  const { session, user, logout } = useAuth();
  const { mode, setMode, isDevRuntime, isOfflineSqlite } = useDataMode();
  const { operationalDate, isDevOverride } = useOperationalDate();
  const { summary: syncSummary, syncing, triggerSync, refresh: refreshSync } = useSyncStatus();
  const { preference, resolvedTheme } = useTheme();

  const [healthStatus, setHealthStatus] = useState<{
    checking: boolean;
    result?: DataHealthOut;
    error?: string;
  }>({ checking: false });
  const [pkgStatus, setPkgStatus] = useState<OfflinePackageStatusOut | null>(null);
  const [pkgError, setPkgError] = useState<string | null>(null);
  const [dataUrlInput, setDataUrlInput] = useState(() => getDataApiBaseUrl());
  const [aiUrlInput, setAiUrlInput] = useState(() => getAiApiBaseUrl());
  const [savedDataUrl, setSavedDataUrl] = useState(() => getDataApiBaseUrl());
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlsSavedMsg, setUrlsSavedMsg] = useState<string | null>(null);
  const [syncActionMsg, setSyncActionMsg] = useState<string | null>(null);
  const [syncActionError, setSyncActionError] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!isOfflineSqlite) {
      setPkgStatus(null);
      setPkgError(null);
      return;
    }
    let active = true;
    void dataService
      .getPackageStatus()
      .then((res) => {
        if (active) {
          setPkgStatus(res);
          setPkgError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setPkgStatus(null);
          setPkgError(
            err instanceof Error ? err.message : 'Unable to read local SQLite package metadata.',
          );
        }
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
        error: err instanceof Error ? err.message : 'Unable to verify local SQLite health.',
      });
    }
  };

  const handleSaveTrustedUrl = () => {
    setSyncActionMsg(null);
    setSyncActionError(false);
    const check = validateTrustedBackendUrl(dataUrlInput);
    if (!check.valid) {
      setUrlError(check.error || 'Untrusted or malformed backend URL.');
      return;
    }
    try {
      setRuntimeApiUrls({ dataBaseUrl: check.normalized });
      setUrlError(null);
      setDataUrlInput(check.normalized);
      setSavedDataUrl(check.normalized);
      setSyncActionMsg(
        check.normalized
          ? 'Saved trusted backend URL on this device. Tap Sync Now when ready to test connectivity and upload.'
          : 'Cleared backend sync URL. Offline SQLite continues saving locally.',
      );
      void refreshSync();
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to save backend URL.');
    }
  };

  const handleSyncNow = async () => {
    setSyncActionMsg(null);
    setSyncActionError(false);
    const check = validateTrustedBackendUrl(dataUrlInput);
    if (!check.valid) {
      setUrlError(check.error || 'Untrusted or malformed backend URL.');
      return;
    }
    try {
      setRuntimeApiUrls({ dataBaseUrl: check.normalized });
      setUrlError(null);
      setDataUrlInput(check.normalized);
      setSavedDataUrl(check.normalized);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to save backend URL.');
      return;
    }

    const out = await triggerSync(true);
    if (!out) return;
    if (out.batchResponse) {
      const b = out.batchResponse;
      const hasIssues = b.conflict_count > 0 || b.rejected_count > 0;
      setSyncActionError(hasIssues);
      setSyncActionMsg(
        `Sync completed: ${b.accepted_count} accepted, ${b.duplicate_count} already synced, ${b.conflict_count} conflict, ${b.rejected_count} rejected.`,
      );
    } else if (out.summary.lastError) {
      setSyncActionError(true);
      setSyncActionMsg(out.summary.lastError);
    } else if (out.summary.backendReachable === true) {
      setSyncActionError(false);
      setSyncActionMsg('Trusted backend reachable. No pending local updates to upload.');
    } else {
      setSyncActionError(false);
      setSyncActionMsg('No pending local updates to sync.');
    }
  };

  const handleConfirmedLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      setConfirmSignOutOpen(false);
    }
  };

  const hasSyncAttention = Boolean(
    syncSummary && (syncSummary.conflict > 0 || syncSummary.failed > 0),
  );

  const syncStatusTiles = syncSummary
    ? [
        {
          key: 'pending',
          label: 'Pending',
          count: syncSummary.pending,
          icon: <Clock size={14} />,
          tone: syncSummary.pending > 0 ? 'ss-badge-warning' : 'ss-badge-neutral',
        },
        {
          key: 'syncing',
          label: 'Syncing',
          count: syncSummary.syncing,
          icon: <RefreshCw size={14} className={syncing || syncSummary.syncing > 0 ? 'ss-spin' : undefined} />,
          tone: syncSummary.syncing > 0 ? 'ss-badge-info' : 'ss-badge-neutral',
        },
        {
          key: 'synced',
          label: 'Synced',
          count: syncSummary.synced,
          icon: <CheckCircle2 size={14} />,
          tone: syncSummary.synced > 0 ? 'ss-badge-success' : 'ss-badge-neutral',
        },
        {
          key: 'failed',
          label: 'Failed',
          count: syncSummary.failed,
          icon: <AlertTriangle size={14} />,
          tone: syncSummary.failed > 0 ? 'ss-badge-error' : 'ss-badge-neutral',
        },
        {
          key: 'conflict',
          label: 'Conflicts',
          count: syncSummary.conflict,
          icon: <ShieldAlert size={14} />,
          tone: syncSummary.conflict > 0 ? 'ss-badge-error' : 'ss-badge-neutral',
        },
      ]
    : [];

  return (
    <div className="ss-page-stack">
      <div className="ss-page-header">
        <div>
          <h2 style={{ fontSize: 20 }}>Profile &amp; Settings</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
            Worker account, local SQLite health, sync queue, and theme preferences.
          </p>
        </div>
        <span className="ss-badge ss-badge-info">{user?.role || 'ASHA_WORKER'}</span>
      </div>

      {/* 1. Identity & Active Session Card */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <span
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'var(--accent-gradient)',
              color: 'var(--text-on-brand)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <UserCheck size={20} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{user?.displayName}</h3>
              <span className="ss-badge ss-badge-soft" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                {user?.ashaId || user?.role}
              </span>
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {session?.source === 'offline_sqlite'
                ? 'Offline Device SQLite Auth'
                : user?.isDevelopmentPreview
                  ? 'Development Preview'
                  : 'Backend Auth'}
              {session?.expiresAt ? ` · Session until ${new Date(session.expiresAt).toLocaleDateString()}` : ''}
            </p>
          </div>
        </div>

        <div className="ss-neu-inset" style={{ padding: 12 }}>
          <div className="ss-kv-grid">
            <div>
              <div className="ss-kv-label">Identifier</div>
              <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
                {user?.identifier}
              </div>
            </div>
            <div>
              <div className="ss-kv-label">Assigned Villages</div>
              <div className="ss-kv-value" style={{ fontSize: 13 }}>
                {user?.assignedVillages?.join(', ') || 'Pending profile'}
              </div>
            </div>
          </div>
        </div>

        <ExpandableSection
          title="Session & Role Security Details"
          subtitle="Session window and authorization boundaries"
          icon={<Shield size={16} />}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            <div>
              <strong>Session Issued:</strong>{' '}
              {session?.issuedAt ? new Date(session.issuedAt).toLocaleString() : 'Active session'}
            </div>
            {session?.expiresAt && (
              <div>
                <strong>Session Expires:</strong> {new Date(session.expiresAt).toLocaleString()}
              </div>
            )}
            <div>
              Role access controls in the UI mirror server authorization rules.
            </div>
          </div>
        </ExpandableSection>
      </Card>

      {/* 2. Appearance & Theme */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="ss-section-header">
          <div className="ss-section-title-group">
            <Palette size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div>
              <h3 style={{ fontSize: 16 }}>Appearance &amp; Theme</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Mode: <strong>{preference}</strong> (active: <strong>{resolvedTheme}</strong>)
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </Card>

      {/* 3. Offline SQLite Data Health Card */}
      {isOfflineSqlite && (
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ss-section-header">
            <div className="ss-section-title-group">
              <HardDrive size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
              <div>
                <h3 style={{ fontSize: 16 }}>SQLite Data Health</h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  On-device register &amp; TypeScript VIS engine
                </p>
              </div>
            </div>

            {pkgStatus && (
              <span
                className={pkgStatus.integrity_ok ? 'ss-badge ss-badge-success' : 'ss-badge ss-badge-error'}
                style={{ fontWeight: 700 }}
              >
                {pkgStatus.integrity_ok ? <ShieldCheck size={13} /> : <AlertTriangle size={13} />}
                <span>Integrity: {pkgStatus.integrity_ok ? 'PASS' : 'FAILED'}</span>
              </span>
            )}
          </div>

          {pkgError && (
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
              {pkgError}
            </div>
          )}

          {pkgStatus && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="ss-neu-inset ss-pkg-grid" style={{ padding: 12, fontSize: 13 }}>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Data Version</div>
                  <strong>
                    v{pkgStatus.package_version} (Schema v{pkgStatus.schema_version})
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Operational Date</div>
                  <strong>{pkgStatus.last_evaluated_date || operationalDate}</strong>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Loaded Households</div>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {pkgStatus.counts.households}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Loaded Members</div>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {pkgStatus.counts.members}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Visit Records</div>
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {pkgStatus.counts.visits}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Baseline Snapshot</div>
                  <strong>{pkgStatus.reference_date}</strong>
                </div>
              </div>

              <div className="ss-neu-inset" style={{ padding: '10px 12px' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Dataset SHA-256 Checksum ({pkgStatus.reference_date} baseline)
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    lineHeight: 1.45,
                    color: 'var(--text-primary)',
                    wordBreak: 'break-all',
                    userSelect: 'all',
                  }}
                >
                  {pkgStatus.source_checksum}
                </div>
              </div>
            </div>
          )}

          {/* SQLite Health Verification Action + Live Result */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Run a live integrity & VIS count query against SQLite
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={healthStatus.checking}
                onClick={() => void checkLiveDataHealth()}
                leftIcon={<Database size={14} />}
                style={{ minHeight: 40 }}
              >
                Verify Local SQLite Health
              </Button>
            </div>

            {healthStatus.result && (
              <div
                role="status"
                className="ss-neu-inset"
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  borderColor: 'var(--status-success-border)',
                  background: 'var(--status-success-bg)',
                  color: 'var(--status-success-text)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                  <CheckCircle2 size={14} />
                  <span>
                    SQLite Check Passed ({healthStatus.result.status} · {healthStatus.result.service})
                  </span>
                </div>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Operational Date: {healthStatus.result.reference_date} · Households:{' '}
                  {healthStatus.result.counts.households} · Due Visit Items:{' '}
                  {healthStatus.result.counts.visit_list_items}
                </span>
              </div>
            )}

            {healthStatus.error && (
              <div
                role="alert"
                className="ss-neu-inset"
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  borderColor: 'var(--status-error-border)',
                  background: 'var(--status-error-bg)',
                  color: 'var(--status-error-text)',
                }}
              >
                <strong>SQLite Verification Failed:</strong> {healthStatus.error}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* 4. Offline-First Sync Queue & Trusted Backend Configuration */}
      {isOfflineSqlite && (
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <RefreshCw
                size={18}
                className={syncing ? 'ss-spin' : undefined}
                style={{ color: 'var(--accent-primary)', flexShrink: 0 }}
              />
              <div>
                <h3 style={{ fontSize: 16 }}>Offline-First Sync Queue</h3>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Saved locally first; synced only on server acknowledgement
                </p>
              </div>
            </div>

            {syncSummary && (
              <span className={syncSummary.networkConnected ? 'ss-badge ss-badge-soft' : 'ss-badge ss-badge-neutral'}>
                {syncSummary.networkConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
                <span>{syncSummary.networkConnected ? syncSummary.networkType : 'Offline'}</span>
              </span>
            )}
          </div>

          {syncSummary && (
            <>
              <div className="ss-sync-grid" aria-label="Sync queue status counts">
                {syncStatusTiles.map((tile) => (
                  <div
                    key={tile.key}
                    className="ss-neu-inset"
                    style={{
                      padding: '10px 8px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      textAlign: 'center',
                    }}
                  >
                    <span
                      className={`ss-badge ${tile.tone}`}
                      style={{ padding: '3px 7px', fontSize: 11 }}
                    >
                      {tile.icon}
                      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                        {tile.count}
                      </span>
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {tile.label}
                    </span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span>
                  {syncSummary.totalActionable > 0
                    ? `${syncSummary.totalActionable} local update(s) waiting for upload or review.`
                    : syncSummary.synced > 0
                      ? 'All collected updates have been confirmed by the sync server.'
                      : 'No local changes queued yet. Updates save directly to device SQLite.'}
                </span>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>
                    Backend Reachability:{' '}
                    <strong>
                      {syncSummary.backendReachable === true
                        ? 'Reachable'
                        : syncSummary.backendReachable === false
                          ? 'Unreachable'
                          : 'Not yet checked'}
                    </strong>
                  </span>
                  {syncSummary.lastSuccessfulSyncAt && (
                    <span>
                      Last Confirmed Sync:{' '}
                      <strong>{new Date(syncSummary.lastSuccessfulSyncAt).toLocaleString()}</strong>
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Trusted Sync Backend URL Configuration */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Server size={15} style={{ color: 'var(--accent-primary)' }} />
                <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-heading)' }}>
                  Trusted Sync Backend URL
                </span>
              </div>
              <span
                className={savedDataUrl ? 'ss-badge ss-badge-soft' : 'ss-badge ss-badge-neutral'}
                style={{ fontSize: 11 }}
              >
                {savedDataUrl ? 'Configured' : 'Local-Only Mode'}
              </span>
            </div>

            <Input
              label="Backend Server Endpoint"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://sync.example.org or http://host.local:8001"
              value={dataUrlInput}
              error={urlError || undefined}
              helperText={
                !savedDataUrl
                  ? 'No sync backend is configured. Offline SQLite continues working normally; configure a trusted HTTPS server or local .local LAN host to sync.'
                  : `Saved endpoint: ${savedDataUrl} (persists across restarts; requires server acknowledgement to mark items synced).`
              }
              onChange={(e) => {
                setDataUrlInput(e.target.value);
                if (urlError) setUrlError(null);
              }}
            />

            <div className="ss-action-row-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleSaveTrustedUrl}
                style={{ minHeight: 44, width: '100%' }}
              >
                Save URL
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={syncing}
                leftIcon={<RefreshCw size={15} />}
                onClick={() => void handleSyncNow()}
                style={{ minHeight: 44, width: '100%' }}
              >
                Sync Now
              </Button>
            </div>

            {(syncActionMsg || syncSummary?.lastError) && (
              <div
                role="status"
                className="ss-neu-inset"
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  borderColor:
                    syncActionError || hasSyncAttention
                      ? 'var(--status-error-border)'
                      : 'var(--status-success-border)',
                  background:
                    syncActionError || hasSyncAttention
                      ? 'var(--status-error-bg)'
                      : 'var(--bg-surface-muted)',
                  color:
                    syncActionError || hasSyncAttention
                      ? 'var(--status-error-text)'
                      : 'var(--text-primary)',
                }}
              >
                {syncActionMsg || syncSummary?.lastError}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Non-Offline (Live API / Dev Mode) Backend Controls */}
      {!isOfflineSqlite && (
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={18} style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h3 style={{ fontSize: 16 }}>Backend Data & AI Integration</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Data: {API_CONFIG.dataBaseUrl || 'Not configured'} · AI: {API_CONFIG.aiBaseUrl || 'Not configured'}
              </p>
            </div>
          </div>

          {mode === 'live_api' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  setRuntimeApiUrls({ dataBaseUrl: dataUrlInput, aiBaseUrl: aiUrlInput });
                  setUrlError(null);
                  setUrlsSavedMsg('Saved local backend URLs for this device.');
                } catch (err) {
                  setUrlsSavedMsg(err instanceof Error ? err.message : 'Untrusted URL.');
                }
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}
            >
              <Input
                label="Data Engine Base URL"
                placeholder="https://... or http://host.local:8001"
                value={dataUrlInput}
                onChange={(e) => setDataUrlInput(e.target.value)}
              />
              <Input
                label="AI Service Base URL"
                placeholder="https://... or http://host.local:8000"
                value={aiUrlInput}
                onChange={(e) => setAiUrlInput(e.target.value)}
              />
              <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Button type="submit" size="sm" variant="secondary">
                  Save Server URLs
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={healthStatus.checking}
                  onClick={() => void checkLiveDataHealth()}
                >
                  Test Data Health Endpoint
                </Button>
                {urlsSavedMsg && (
                  <span style={{ fontSize: 12.5, color: 'var(--text-heading)' }}>{urlsSavedMsg}</span>
                )}
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Developer Mode Controls */}
      {isDevRuntime && (
        <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <ExpandableSection
            title="Developer Diagnostics"
            subtitle="Adapter mode and operational evaluation date overrides"
            icon={<Database size={16} />}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
          </ExpandableSection>
        </Card>
      )}

      {/* 5. Sign Out Section */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <h3 style={{ fontSize: 16 }}>Session Management</h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
            Signing out locks this session without deleting locally saved households, visit updates, notes, or pending sync queue items.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          onClick={() => setConfirmSignOutOpen(true)}
          leftIcon={<LogOut size={16} />}
          style={{ minHeight: 44 }}
        >
          Sign Out of Session
        </Button>
      </Card>

      {/* Sign Out Confirmation Modal */}
      <Modal
        open={confirmSignOutOpen}
        onClose={() => !signingOut && setConfirmSignOutOpen(false)}
        title="Sign out of MedShield?"
        subtitle="Local records remain protected on this device"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={signingOut}
              onClick={() => setConfirmSignOutOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={signingOut}
              leftIcon={<LogOut size={15} />}
              onClick={() => void handleConfirmedLogout()}
            >
              Confirm Sign Out
            </Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, color: 'var(--text-secondary)' }}>
          <p>
            You can sign back in anytime using your offline ASHA credentials without internet access.
          </p>
          {isOfflineSqlite && (syncSummary?.totalActionable ?? 0) > 0 && (
            <div className="ss-neu-inset" style={{ padding: '10px 12px', fontSize: 13 }}>
              <strong style={{ color: 'var(--text-heading)' }}>
                {syncSummary?.totalActionable} unsynced local update(s) preserved:
              </strong>{' '}
              Your offline visits, alerts, and follow-up notes will remain safely queued in SQLite for your account.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
