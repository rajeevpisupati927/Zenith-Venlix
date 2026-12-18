import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  HelpCircle,
  Server,
  ShieldCheck,
  User,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useDataMode } from '../hooks/useDataMode';
import { resolveRoleConfig } from '../roles/roleRegistry';
import { AuthServiceError } from '../types/domain';
import { DevAuthPreviewOutcome } from '../services/auth/authAdapter';
import {
  getAiApiBaseUrl,
  getDataApiBaseUrl,
  setRuntimeApiUrls,
} from '../services/api/apiConfig';
import { AppLogo, Button, Card, Input, Modal, PasswordInput, ThemeToggle } from '../components/common';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    login,
    enterPreviewSession,
    provisionAccount,
    isDevPreviewEnabled,
    isOfflineSqliteAuth,
    isLoading,
  } = useAuth();
  const { mode: dataMode } = useDataMode();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [devOutcome, setDevOutcome] = useState<DevAuthPreviewOutcome>('success');

  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [authError, setAuthError] = useState<{
    kind: 'invalid' | 'network' | 'pending' | 'unprovisioned';
    message: string;
  } | null>(null);

  const [activateOpen, setActivateOpen] = useState(false);
  const [actAshaId, setActAshaId] = useState('');
  const [actAshaName, setActAshaName] = useState('');
  const [actPassword, setActPassword] = useState('');
  const [actCurrentPassword, setActCurrentPassword] = useState('');
  const [actLoading, setActLoading] = useState(false);
  const [actStatus, setActStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotResult, setForgotResult] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const { requestPasswordReset } = useAuth();

  const [serverOpen, setServerOpen] = useState(false);
  const [dataServerInput, setDataServerInput] = useState(() => getDataApiBaseUrl());
  const [aiServerInput, setAiServerInput] = useState(() => getAiApiBaseUrl());
  const [serverSavedNote, setServerSavedNote] = useState<string | null>(null);

  const validate = (): boolean => {
    const errors: { identifier?: string; password?: string } = {};
    const trimmedId = identifier.trim();
    const trimmedSecret = password.trim();

    if (!trimmedId) {
      errors.identifier = isDevPreviewEnabled
        ? 'Enter your username or 10-digit mobile number.'
        : 'Enter your assigned ASHA ID (e.g. ASHA-096P).';
    } else if (trimmedId.length < 2) {
      errors.identifier = 'ASHA ID must be at least 2 characters.';
    }

    if (!trimmedSecret) {
      errors.password = isOfflineSqliteAuth || isDevPreviewEnabled
        ? 'Enter your password.'
        : 'Enter your registered ASHA Name (e.g. Sunaina Devi).';
    } else if (trimmedSecret.length < 2) {
      errors.password = isOfflineSqliteAuth || isDevPreviewEnabled
        ? 'Password must be at least 2 characters.'
        : 'ASHA Name must be at least 2 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const navigateForRole = (role: string) => {
    const roleCfg = resolveRoleConfig(role);
    navigate(roleCfg ? roleCfg.defaultPath : '/access-pending', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!validate()) return;

    try {
      const session = await login(
        { identifier: identifier.trim(), password, rememberMe },
        isDevPreviewEnabled ? { devSimulatedOutcome: devOutcome } : undefined,
      );
      navigateForRole(session.user.role);
    } catch (err) {
      if (err instanceof AuthServiceError) {
        if (err.code === 'ACCOUNT_NOT_PROVISIONED') {
          setAuthError({ kind: 'unprovisioned', message: err.message });
        } else if (err.code === 'INVALID_CREDENTIALS') {
          setAuthError({ kind: 'invalid', message: err.message });
        } else if (err.code === 'NETWORK_ERROR') {
          setAuthError({ kind: 'network', message: err.message });
        } else {
          setAuthError({ kind: 'pending', message: err.message });
        }
      } else {
        setAuthError({
          kind: 'network',
          message: 'Unexpected error while attempting sign in.',
        });
      }
    }
  };

  const handleQuickDevPreview = async () => {
    setAuthError(null);
    try {
      const session = await enterPreviewSession(rememberMe);
      navigateForRole(session.user.role);
    } catch (err) {
      setAuthError({
        kind: 'pending',
        message: err instanceof Error ? err.message : 'Unable to enter preview session.',
      });
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActStatus(null);
    setActLoading(true);
    try {
      const res = await provisionAccount({
        ashaId: actAshaId,
        ashaName: actAshaName,
        password: actPassword,
        currentPassword: actCurrentPassword || undefined,
      });
      setIdentifier(res.ashaId);
      setPassword(actPassword);
      setAuthError(null);
      setActStatus({
        kind: 'success',
        message: `Local account activated for ${res.displayName} (${res.ashaId}). You can now sign in offline.`,
      });
    } catch (err) {
      setActStatus({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to activate local ASHA account.',
      });
    } finally {
      setActLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotIdentifier.trim()) {
      setForgotResult('Please enter your registered username or mobile number.');
      return;
    }
    setForgotLoading(true);
    try {
      const res = await requestPasswordReset(forgotIdentifier);
      setForgotResult(res.message);
    } catch (err) {
      setForgotResult(
        err instanceof Error ? err.message : 'Password recovery service is unavailable.',
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 'calc(68px + env(safe-area-inset-top, 0px)) 16px 24px',
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'fixed',
          top: 'calc(16px + env(safe-area-inset-top, 0px))',
          right: 16,
          zIndex: 20,
        }}
      >
        <ThemeToggle />
      </div>

      <div style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Branding Header */}
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <div style={{ display: 'inline-flex', justifyContent: 'center', marginBottom: 12 }}>
            <AppLogo size={74} framed />
          </div>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>MedShield</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            Frontline Health-Worker Companion · HC-05 (ZENITH ’26)
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Offline / 2G ASHA &amp; ANM Assistant · Mon, 26 Oct 2026 · Synthetic Data (Not for Clinical Use)
          </p>
        </div>

        {/* Main Login Card */}
        <Card padding={24}>
          <div style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 19 }}>Health Worker Sign In</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
              {isOfflineSqliteAuth
                ? 'Sign in offline using your ASHA ID and local device password (backed by SQLite).'
                : isDevPreviewEnabled
                  ? 'Sign in with your assigned worker credentials. Your dashboard role is determined automatically by your account.'
                  : 'Sign in using your ASHA ID and registered ASHA Name from the Chandrapuri Block ASHA register.'}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="ss-neu-inset"
              style={{
                padding: '12px 14px',
                marginBottom: 16,
                borderColor: 'var(--priority-1-border)',
                background: 'var(--priority-1-surface)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              {authError.kind === 'network' ? (
                <WifiOff size={18} style={{ flexShrink: 0, marginTop: 2, color: 'var(--text-heading)' }} />
              ) : (
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2, color: 'var(--text-heading)' }} />
              )}
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                <strong style={{ display: 'block', marginBottom: 2 }}>
                  {authError.kind === 'unprovisioned'
                    ? 'Local Account Not Activated'
                    : authError.kind === 'invalid'
                      ? 'Invalid ASHA Credentials'
                      : authError.kind === 'network'
                        ? 'Network Connection Error'
                        : 'Authentication Error'}
                </strong>
                <div>{authError.message}</div>
                {authError.kind === 'unprovisioned' && isOfflineSqliteAuth && (
                  <div style={{ marginTop: 8 }}>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActAshaId(identifier.trim());
                        setActAshaName('');
                        setActPassword('');
                        setActStatus(null);
                        setActivateOpen(true);
                      }}
                    >
                      Activate Local Account Now
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input
              label={isDevPreviewEnabled ? 'Username or Mobile Number' : 'ASHA ID'}
              name="identifier"
              autoComplete="username"
              placeholder={isDevPreviewEnabled ? 'e.g. asha_sunaina or 9876543210' : 'e.g. ASHA-096P'}
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (fieldErrors.identifier) setFieldErrors((f) => ({ ...f, identifier: undefined }));
              }}
              error={fieldErrors.identifier}
              leftIcon={<UserCheck size={16} />}
            />

            {isOfflineSqliteAuth || isDevPreviewEnabled ? (
              <PasswordInput
                label={isOfflineSqliteAuth ? 'Local Password' : 'Password'}
                name="password"
                autoComplete="current-password"
                placeholder={isOfflineSqliteAuth ? 'Enter your offline device password' : 'Enter your password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined }));
                }}
                error={fieldErrors.password}
              />
            ) : (
              <Input
                label="ASHA Name"
                name="ashaName"
                autoComplete="name"
                placeholder="e.g. Sunaina Devi"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined }));
                }}
                error={fieldErrors.password}
                leftIcon={<User size={16} />}
              />
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  minHeight: 44,
                }}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ accentColor: 'var(--accent-primary)', width: 16, height: 16 }}
                />
                Remember me on this device
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {isOfflineSqliteAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      setActAshaId(identifier.trim());
                      setActAshaName('');
                      setActPassword('');
                      setActStatus(null);
                      setActivateOpen(true);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-link)',
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '8px 6px',
                      minHeight: 44,
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    Activate / Reset Local Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setForgotIdentifier(identifier);
                    setForgotResult(null);
                    setForgotOpen(true);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-link)',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '8px 6px',
                    minHeight: 44,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {isDevPreviewEnabled ? 'Forgot password?' : 'Sign-in help?'}
                </button>
              </div>
            </div>

            {isDevPreviewEnabled && (
              <div
                className="ss-neu-inset"
                style={{
                  padding: 12,
                  fontSize: 12.5,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--text-heading)' }}>
                  <ShieldCheck size={15} />
                  <span>Development Preview Controls (Dev Only)</span>
                </div>
                <p style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Real backend auth is not yet implemented. Form submission below uses the
                  isolated development preview adapter (disabled in production).
                </p>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Simulate Login Outcome:
                  </span>
                  <select
                    value={devOutcome}
                    onChange={(e) => setDevOutcome(e.target.value as DevAuthPreviewOutcome)}
                    className="ss-input"
                    style={{ minHeight: 44, padding: '8px 10px', fontSize: 13 }}
                  >
                    <option value="success">Preview Session (ASHA_WORKER)</option>
                    <option value="invalid_credentials">Simulate Invalid Credentials State</option>
                    <option value="network_error">Simulate Network Error State</option>
                  </select>
                </label>
              </div>
            )}

            <Button type="submit" fullWidth loading={isLoading} rightIcon={<ArrowRight size={16} />}>
              {isDevPreviewEnabled ? 'Sign In (Dev Preview Adapter)' : 'Sign In'}
            </Button>
          </form>

          {isDevPreviewEnabled && (
            <div
              style={{
                marginTop: 14,
                paddingTop: 14,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <Button
                type="button"
                variant="secondary"
                fullWidth
                disabled={isLoading}
                onClick={handleQuickDevPreview}
              >
                Quick Enter ASHA Worker Preview (Dev Only)
              </Button>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center' }}>
                For UI evaluation only — not real authentication.
              </span>
            </div>
          )}
        </Card>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          {dataMode === 'live_api' && (
            <button
              type="button"
              onClick={() => {
                setDataServerInput(getDataApiBaseUrl());
                setAiServerInput(getAiApiBaseUrl());
                setServerSavedNote(null);
                setServerOpen(true);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-link)',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 8px',
              }}
            >
              <Server size={13} />
              <span>
                Configure Local Server ({getDataApiBaseUrl() || 'Not configured'})
              </span>
            </button>
          )}
          <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
            Clinician-assisting workflow only. Always follow ANM / Medical Officer guidance.
          </p>
        </div>
      </div>

      {/* Offline Local ASHA Account Activation Modal */}
      <Modal
        open={activateOpen}
        onClose={() => setActivateOpen(false)}
        title="Activate / Reset Local ASHA Account"
        subtitle="Verify your ASHA ID and registered ASHA Name against the local device SQLite register to set an offline password."
        footer={
          <Button variant="secondary" onClick={() => setActivateOpen(false)}>
            Close
          </Button>
        }
      >
        <form onSubmit={handleActivateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label="ASHA ID"
            placeholder="e.g. ASHA-096P"
            value={actAshaId}
            onChange={(e) => setActAshaId(e.target.value)}
            leftIcon={<UserCheck size={16} />}
          />
          <Input
            label="Registered ASHA Name"
            placeholder="e.g. Sunaina Devi"
            value={actAshaName}
            onChange={(e) => setActAshaName(e.target.value)}
            leftIcon={<User size={16} />}
          />
          <PasswordInput
            label="Set Local Password (min 6 characters)"
            placeholder="Choose an offline password for this device"
            value={actPassword}
            onChange={(e) => setActPassword(e.target.value)}
          />
          <PasswordInput
            label="Current Local Password (only if updating an existing account)"
            placeholder="Leave blank on first-time activation"
            value={actCurrentPassword}
            onChange={(e) => setActCurrentPassword(e.target.value)}
          />
          {actStatus && (
            <div
              className="ss-neu-inset"
              role={actStatus.kind === 'error' ? 'alert' : 'status'}
              style={{
                padding: 12,
                fontSize: 13,
                borderColor:
                  actStatus.kind === 'error'
                    ? 'var(--priority-1-border)'
                    : 'var(--accent-soft-border)',
                background:
                  actStatus.kind === 'error'
                    ? 'var(--priority-1-surface)'
                    : 'var(--accent-gradient-soft)',
              }}
            >
              {actStatus.message}
            </div>
          )}
          <Button type="submit" loading={actLoading}>
            Activate Local Credential
          </Button>
        </form>
      </Modal>

      {/* Local Server URL Modal */}
      <Modal
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        title="Local Backend Server Configuration"
        subtitle="Connect this app to your local Chandrapuri Block backend on the same Wi-Fi/LAN or emulator."
        footer={
          <Button variant="secondary" onClick={() => setServerOpen(false)}>
            Close
          </Button>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRuntimeApiUrls({
              dataBaseUrl: dataServerInput,
              aiBaseUrl: aiServerInput,
            });
            setAuthError(null);
            setServerSavedNote('Local server URLs saved on this device.');
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <Input
            label="Data Engine API URL (/v1/data/*)"
            placeholder="e.g. http://192.168.1.10:8001 or http://10.0.2.2:8001"
            value={dataServerInput}
            onChange={(e) => setDataServerInput(e.target.value)}
            leftIcon={<Server size={16} />}
            helperText="Emulator host: http://10.0.2.2:8001 · Physical phone: laptop LAN IP"
          />
          <Input
            label="AI Service API URL (/v1/ask)"
            placeholder="e.g. http://192.168.1.10:8000 or http://10.0.2.2:8000"
            value={aiServerInput}
            onChange={(e) => setAiServerInput(e.target.value)}
            leftIcon={<Server size={16} />}
          />
          {serverSavedNote && (
            <div
              className="ss-neu-inset"
              style={{ padding: 10, fontSize: 13, color: 'var(--text-heading)' }}
              role="status"
            >
              {serverSavedNote}
            </div>
          )}
          <Button type="submit">Save Server URLs</Button>
        </form>
      </Modal>

      {/* Sign-In Help / Password Recovery Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title={isDevPreviewEnabled ? 'Password Recovery' : 'ASHA Account Sign-In Help'}
        subtitle={
          isDevPreviewEnabled
            ? 'Request assistance resetting your worker account password.'
            : 'ASHA accounts are authenticated directly against the Chandrapuri Block ASHA register.'
        }
        footer={
          <Button variant="secondary" onClick={() => setForgotOpen(false)}>
            Close
          </Button>
        }
      >
        <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label={isDevPreviewEnabled ? 'Registered Username or Mobile Number' : 'ASHA ID'}
            placeholder={isDevPreviewEnabled ? 'Enter username or mobile number' : 'e.g. ASHA-096P'}
            value={forgotIdentifier}
            onChange={(e) => setForgotIdentifier(e.target.value)}
            leftIcon={<HelpCircle size={16} />}
          />
          {forgotResult && (
            <div
              className="ss-neu-inset"
              style={{ padding: 12, fontSize: 13, color: 'var(--text-secondary)' }}
              role="status"
            >
              {forgotResult}
            </div>
          )}
          <Button type="submit" loading={forgotLoading}>
            {isDevPreviewEnabled ? 'Submit Recovery Request' : 'Check Sign-In Guidance'}
          </Button>
        </form>
      </Modal>
    </div>
  );
};
