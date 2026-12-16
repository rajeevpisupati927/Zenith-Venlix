import React, { useEffect, useState } from 'react';
import { Database, LogOut, Palette, RefreshCw, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import {
  API_CONFIG,
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
} from '../../services/api/apiConfig';
import { VIS_EVALUATION_DATE_ISO } from '../../data_engine/config';
import { setDevOperationalDateOverride } from '../../utils/operationalDate';
import { dataService } from '../../services/data/dataService';
import { DataHealthOut, OfflinePackageStatusOut } from '../../types/domain';
import { Button, Card, Input, ThemeToggle } from '../../components/common';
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* User & Role Card */}
      <Card padding={20} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: 'var(--accent-gradient)',
              color: 'var(--text-on-brand)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UserCheck size={20} />
          </span>
          <div>
            <h2 style={{ fontSize: 19 }}>{user?.displayName}</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Identifier: {user?.identifier} · Session Source:{' '}
              {session?.source === 'offline_sqlite'
                ? 'Offline Device SQLite'
                : user?.isDevelopmentPreview
                  ? 'Development Preview'
                  : 'Backend Auth'}
              {session?.expiresAt ? ` · Expires: ${new Date(session.expiresAt).toLocaleString()}` : ''}
            </p>
          </div>
        </div>

        <div
          className="ss-neu-inset"
          style={{
            padding: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            fontSize: 13.5,
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Assigned Role</div>
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{user?.role}</strong>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>ASHA ID</div>
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{user?.ashaId || 'Not assigned'}</strong>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Assigned Villages</div>
            <strong>{user?.assignedVillages?.join(', ') || 'Pending backend profile'}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-muted)' }}>
          <Shield size={14} />
          <span>
            Frontend role routing is for UI organization only; authorization must be enforced by
            backend services.
          </span>
        </div>
      </Card>

      {/* Theme Settings */}
      <Card padding={20} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Palette size={19} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h3 style={{ fontSize: 17 }}>Appearance & Theme</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Active preference: <strong>{preference}</strong> (resolved to{' '}
              <strong>{resolvedTheme}</strong>). Saved on this device.
            </p>
          </div>
        </div>

        <div>
          <ThemeToggle />
        </div>
      </Card>

      {/* Integration & Data Adapter Settings */}
      <Card padding={20} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Database size={19} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h3 style={{ fontSize: 17 }}>
              {isOfflineSqlite ? 'Offline SQLite & Data Package' : 'Backend Data & AI Integration'}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {isOfflineSqlite
                ? 'Running on-device SQLite + TypeScript VIS engine (no laptop or internet required for data & auth).'
                : `Data Engine Base URL: ${API_CONFIG.dataBaseUrl || 'Not configured'} · AI Base URL: ${API_CONFIG.aiBaseUrl || 'Not configured'}`}
            </p>
          </div>
        </div>

        {isOfflineSqlite && pkgStatus && (
          <div
            className="ss-neu-inset"
            style={{
              padding: 12,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              fontSize: 13,
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Operational Date</div>
              <strong>{pkgStatus.last_evaluated_date || operationalDate}</strong>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Package Snapshot</div>
              <strong>v{pkgStatus.package_version} ({pkgStatus.reference_date})</strong>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>SQLite Integrity</div>
              <strong>{pkgStatus.integrity_ok ? 'PASS' : 'FAILED'}</strong>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Loaded Records</div>
              <strong>
                {pkgStatus.counts.households} HH · {pkgStatus.counts.members} Members · {pkgStatus.counts.visits} Visits
              </strong>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Checksum</div>
              <strong style={{ fontFamily: 'var(--font-mono)' }}>
                {pkgStatus.source_checksum.slice(0, 12)}...
              </strong>
            </div>
          </div>
        )}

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
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}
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
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isOfflineSqlite && syncSummary && (
              <div
                className="ss-neu-inset"
                style={{
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>Offline-First Sync Queue</strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Network: {syncSummary.networkConnected ? syncSummary.networkType : 'Offline'} ·{' '}
                    Pending: {syncSummary.pending} · Failed: {syncSummary.failed} · Conflict:{' '}
                    {syncSummary.conflict} · Synced: {syncSummary.synced}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 210 }}>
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
                {syncSummary.lastSuccessfulSyncAt && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Last Synced: {new Date(syncSummary.lastSuccessfulSyncAt).toLocaleString()}
                  </div>
                )}
                {(syncActionMsg || syncSummary.lastError) && (
                  <div
                    role="status"
                    style={{
                      fontSize: 12.5,
                      color:
                        syncSummary.conflict > 0 || syncSummary.failed > 0
                          ? 'var(--priority-1-text)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {syncActionMsg || syncSummary.lastError}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={healthStatus.checking}
                onClick={() => void checkLiveDataHealth()}
              >
                Verify Local SQLite Health
              </Button>
            </div>
          </div>
        )}

        {isDevRuntime && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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

        {healthStatus.result && (
          <div className="ss-neu-inset" style={{ padding: 12, fontSize: 13 }}>
            <strong>Service Health:</strong> {healthStatus.result.status} (
            {healthStatus.result.service}) · Reference Date: {healthStatus.result.reference_date} ·
            Households: {healthStatus.result.counts.households}, Visit Items:{' '}
            {healthStatus.result.counts.visit_list_items}
          </div>
        )}

        {healthStatus.error && (
          <div
            className="ss-neu-inset"
            style={{
              padding: 12,
              fontSize: 13,
              borderColor: 'var(--priority-1-border)',
              background: 'var(--priority-1-surface)',
            }}
          >
            <strong>Health Check Error:</strong> {healthStatus.error}
          </div>
        )}
      </Card>

      {/* Sign Out */}
      <Card padding={18}>
        <Button
          variant="secondary"
          onClick={() => void logout()}
          leftIcon={<LogOut size={16} />}
        >
          Sign Out of Session
        </Button>
      </Card>
    </div>
  );
};
