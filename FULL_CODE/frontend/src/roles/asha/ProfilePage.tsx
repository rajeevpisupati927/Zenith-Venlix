import React, { useState } from 'react';
import { Database, LogOut, Palette, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import {
  API_CONFIG,
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
} from '../../services/api/apiConfig';
import { dataService } from '../../services/data/dataService';
import { DataHealthOut } from '../../types/domain';
import { Button, Card, Input, ThemeToggle } from '../../components/common';
import { useTheme } from '../../theme/ThemeProvider';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const { mode, setMode, isDevRuntime } = useDataMode();
  const { preference, resolvedTheme } = useTheme();

  const [healthStatus, setHealthStatus] = useState<{
    checking: boolean;
    result?: DataHealthOut;
    error?: string;
  }>({ checking: false });
  const [dataUrlInput, setDataUrlInput] = useState(() => getDataApiBaseUrl());
  const [aiUrlInput, setAiUrlInput] = useState(() => getAiApiBaseUrl());
  const [urlsSavedMsg, setUrlsSavedMsg] = useState<string | null>(null);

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
              {user?.isDevelopmentPreview ? 'Development Preview' : 'Backend Auth'}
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
            <h3 style={{ fontSize: 17 }}>Backend Data & AI Integration</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Data Engine Base URL:{' '}
              <code style={{ fontFamily: 'var(--font-mono)' }}>
                {API_CONFIG.dataBaseUrl || 'Not configured'}
              </code>{' '}
              · AI Base URL:{' '}
              <code style={{ fontFamily: 'var(--font-mono)' }}>
                {API_CONFIG.aiBaseUrl || 'Not configured'}
              </code>
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRuntimeApiUrls({ dataBaseUrl: dataUrlInput, aiBaseUrl: aiUrlInput });
            setUrlsSavedMsg('Saved local backend URLs for this device.');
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

        {isDevRuntime && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
