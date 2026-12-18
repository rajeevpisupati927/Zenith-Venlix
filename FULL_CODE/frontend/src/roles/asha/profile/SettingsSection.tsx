import React, { useState } from 'react';
import { Activity, ChevronRight, Palette, Wrench } from 'lucide-react';
import { DataHealthOut, DataSourceMode, OfflinePackageStatusOut } from '../../../types/domain';
import { t } from '../../../i18n/strings';
import { useTheme } from '../../../theme/ThemeProvider';
import { VIS_EVALUATION_DATE_ISO } from '../../../data_engine/config';
import { setDevOperationalDateOverride } from '../../../utils/operationalDate';
import {
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
} from '../../../services/api/apiConfig';
import {
  Banner,
  Button,
  Card,
  Input,
  SectionHeader,
  StatusChip,
  TechnicalDetails,
  ThemeToggle,
} from '../../../components/common';

interface SettingsSectionProps {
  mode: DataSourceMode;
  setMode: (mode: DataSourceMode) => void;
  isDevRuntime: boolean;
  isOfflineSqlite: boolean;
  operationalDate: string;
  isDevOverride: boolean;
  pkgStatus: OfflinePackageStatusOut | null;
  healthStatus: {
    checking: boolean;
    result?: DataHealthOut;
    error?: string;
  };
  onVerifyHealth: () => Promise<void>;
  onRefreshSync: () => Promise<unknown>;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  mode,
  setMode,
  isDevRuntime,
  isOfflineSqlite,
  operationalDate,
  isDevOverride,
  pkgStatus,
  healthStatus,
  onVerifyHealth,
  onRefreshSync,
}) => {
  const { preference, resolvedTheme } = useTheme();
  const [dataUrlInput, setDataUrlInput] = useState(() => getDataApiBaseUrl());
  const [aiUrlInput, setAiUrlInput] = useState(() => getAiApiBaseUrl());
  const [urlsSavedMsg, setUrlsSavedMsg] = useState<string | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Appearance Card */}
      <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
            <Palette size={20} strokeWidth={1.75} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div>
              <h3 style={{ font: 'var(--text-title)', color: 'var(--text-heading)' }}>
                {t('more.appearanceTitle')}
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                Active: {preference} ({resolvedTheme})
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </Card>

      {/* Settings > Advanced (collapsed by default for supervisors and setup) */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <details className="ss-advanced-details">
          <summary className="ss-advanced-summary">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <Wrench size={20} strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <span>Settings › Advanced</span>
            </span>
            <ChevronRight size={20} strokeWidth={1.75} className="ss-tech-details-chevron" />
          </summary>

          <div className="ss-advanced-body">
            <Banner variant="warn">For supervisors and setup</Banner>

            {/* Database Check */}
            {isOfflineSqlite && pkgStatus && (
              <div className="ss-inner-section">
                <SectionHeader
                  title="Data check"
                  action={
                    <StatusChip variant={pkgStatus.integrity_ok ? 'success' : 'danger'}>
                      {pkgStatus.integrity_ok ? 'Checked' : t('sync.needsReview')}
                    </StatusChip>
                  }
                />
                <div className="ss-kv-grid">
                  <div>
                    <div className="ss-kv-label">Operational date</div>
                    <div className="ss-kv-value">{pkgStatus.last_evaluated_date || operationalDate}</div>
                  </div>
                  <div>
                    <div className="ss-kv-label">Loaded counts</div>
                    <div className="ss-kv-value">
                      {pkgStatus.counts.households} homes · {pkgStatus.counts.members} members ·{' '}
                      {pkgStatus.counts.visits} visits
                    </div>
                  </div>
                </div>
                <TechnicalDetails>
                  <div>Package version: <code>v{pkgStatus.package_version}</code></div>
                  <div>Schema version: <code>v{pkgStatus.schema_version}</code></div>
                  <div>Reference date: <code>{pkgStatus.reference_date}</code></div>
                  <div>Checksum: <code>{pkgStatus.source_checksum}</code></div>
                </TechnicalDetails>
              </div>
            )}

            {/* Verify Button */}
            <div className="ss-inner-section">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={healthStatus.checking}
                  onClick={() => void onVerifyHealth()}
                  leftIcon={<Activity size={16} strokeWidth={1.75} />}
                >
                  {isOfflineSqlite ? 'Verify local data' : 'Test server health'}
                </Button>
              </div>
              {healthStatus.result && (
                <Banner variant="info">
                  Status: {healthStatus.result.status} ({healthStatus.result.counts.households} homes,{' '}
                  {healthStatus.result.counts.visit_list_items} visits)
                </Banner>
              )}
              {healthStatus.error && (
                <Banner variant="danger">{healthStatus.error}</Banner>
              )}
            </div>

            {/* Sync Server URL Fields */}
            <div className="ss-inner-section">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    setRuntimeApiUrls({ dataBaseUrl: dataUrlInput, aiBaseUrl: aiUrlInput });
                    setUrlsSavedMsg('Saved server URLs on this device.');
                    void onRefreshSync();
                  } catch (err) {
                    setUrlsSavedMsg(err instanceof Error ? err.message : 'Untrusted URL.');
                  }
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <Input
                  label="Sync server address"
                  placeholder="http://192.168.x.x:8001"
                  value={dataUrlInput}
                  onChange={(e) => setDataUrlInput(e.target.value)}
                />
                <Input
                  label="AI server address"
                  placeholder="http://192.168.x.x:8000"
                  value={aiUrlInput}
                  onChange={(e) => setAiUrlInput(e.target.value)}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <Button type="submit" size="sm" variant="secondary">
                    Save server addresses
                  </Button>
                  {urlsSavedMsg && (
                    <span style={{ fontSize: 13, color: 'var(--text-heading)' }}>{urlsSavedMsg}</span>
                  )}
                </div>
              </form>
            </div>

            {/* Dev Adapter Controls */}
            {isDevRuntime && (
              <div className="ss-inner-section">
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  Development runtime options
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant={mode === 'offline_sqlite' ? 'primary' : 'secondary'}
                    onClick={() => setMode('offline_sqlite')}
                  >
                    Offline SQLite
                  </Button>
                  <Button
                    size="sm"
                    variant={mode === 'dev_mock' ? 'primary' : 'secondary'}
                    onClick={() => setMode('dev_mock')}
                  >
                    UI preview fixtures
                  </Button>
                  <Button
                    size="sm"
                    variant={mode === 'live_api' ? 'primary' : 'secondary'}
                    onClick={() => setMode('live_api')}
                  >
                    Live server
                  </Button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant={!isDevOverride ? 'primary' : 'secondary'}
                    onClick={() => setDevOperationalDateOverride(null)}
                  >
                    Device local date
                  </Button>
                  <Button
                    size="sm"
                    variant={isDevOverride ? 'primary' : 'secondary'}
                    onClick={() => setDevOperationalDateOverride(VIS_EVALUATION_DATE_ISO)}
                  >
                    Eval date ({VIS_EVALUATION_DATE_ISO})
                  </Button>
                </div>
              </div>
            )}
          </div>
        </details>
      </Card>
    </div>
  );
};
