import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  HeartHandshake,
  HelpCircle,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { resolveRoleConfig } from '../roles/roleRegistry';
import { AuthServiceError } from '../types/domain';
import { DevAuthPreviewOutcome } from '../services/auth/authAdapter';
import { Button, Card, Input, Modal, PasswordInput, ThemeToggle } from '../components/common';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, enterPreviewSession, isDevPreviewEnabled, isLoading } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [devOutcome, setDevOutcome] = useState<DevAuthPreviewOutcome>('success');

  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [authError, setAuthError] = useState<{
    kind: 'invalid' | 'network' | 'pending';
    message: string;
  } | null>(null);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotResult, setForgotResult] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const { requestPasswordReset } = useAuth();

  const validate = (): boolean => {
    const errors: { identifier?: string; password?: string } = {};
    const trimmedId = identifier.trim();

    if (!trimmedId) {
      errors.identifier = 'Enter your username or 10-digit mobile number.';
    } else if (/^\d+$/.test(trimmedId) && trimmedId.length !== 10) {
      errors.identifier = 'Mobile number must be 10 digits.';
    } else if (trimmedId.length < 3) {
      errors.identifier = 'Username must be at least 3 characters.';
    }

    if (!password) {
      errors.password = 'Enter your password.';
    } else if (password.length < 4) {
      errors.password = 'Password must be at least 4 characters.';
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
        if (err.code === 'INVALID_CREDENTIALS') {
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
        padding: '24px 16px',
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'fixed',
          top: 16,
          right: 16,
          zIndex: 20,
        }}
      >
        <ThemeToggle />
      </div>

      <div style={{ width: '100%', maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Branding Header */}
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 18,
              background: 'var(--accent-gradient)',
              color: 'var(--text-on-brand)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(0, 119, 182, 0.28)',
              marginBottom: 14,
            }}
          >
            <HeartHandshake size={30} />
          </div>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>Swasthya Saathi</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
            Frontline Community Healthcare Companion · Chandrapuri Block
          </p>
        </div>

        {/* Main Login Card */}
        <Card padding={24}>
          <div style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 19 }}>Health Worker Sign In</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
              Sign in with your assigned worker credentials. Your dashboard role is determined
              automatically by your account.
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
                  {authError.kind === 'invalid'
                    ? 'Invalid Credentials'
                    : authError.kind === 'network'
                      ? 'Network Connection Error'
                      : 'Authentication Service Pending'}
                </strong>
                {authError.message}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input
              label="Username or Mobile Number"
              name="identifier"
              autoComplete="username"
              placeholder="e.g. asha_sunaina or 9876543210"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (fieldErrors.identifier) setFieldErrors((f) => ({ ...f, identifier: undefined }));
              }}
              error={fieldErrors.identifier}
              leftIcon={<Smartphone size={16} />}
            />

            <PasswordInput
              label="Password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: undefined }));
              }}
              error={fieldErrors.password}
            />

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
                  minHeight: 36,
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
                  color: 'var(--accent-primary)',
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: '6px 4px',
                }}
              >
                Forgot password?
              </button>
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
                    style={{ minHeight: 38, padding: '6px 10px', fontSize: 13 }}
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

        <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
          Clinician-assisting workflow only. Always follow ANM / Medical Officer guidance.
        </p>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Password Recovery"
        subtitle="Request assistance resetting your worker account password."
        footer={
          <Button variant="secondary" onClick={() => setForgotOpen(false)}>
            Close
          </Button>
        }
      >
        <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label="Registered Username or Mobile Number"
            placeholder="Enter username or mobile number"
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
            Submit Recovery Request
          </Button>
        </form>
      </Modal>
    </div>
  );
};
