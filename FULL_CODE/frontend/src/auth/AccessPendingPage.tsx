import React from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button, Card, ThemeToggle } from '../components/common';

export const AccessPendingPage: React.FC = () => {
  const { user, logout } = useAuth();

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div style={{ position: 'fixed', top: 16, right: 16 }}>
        <ThemeToggle compact />
      </div>

      <Card style={{ maxWidth: 480, width: '100%', padding: 28, textAlign: 'center' }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: 'var(--accent-soft-bg)',
            color: 'var(--text-heading)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
          }}
        >
          <ShieldAlert size={28} />
        </div>

        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Dashboard Access Pending</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 18 }}>
          Your account is signed in, but the assigned role{' '}
          <code
            style={{
              fontFamily: 'var(--font-mono)',
              padding: '2px 6px',
              borderRadius: 6,
              background: 'var(--bg-surface-muted)',
              color: 'var(--text-heading)',
            }}
          >
            {user?.role || 'UNASSIGNED'}
          </code>{' '}
          does not have an active dashboard module registered yet.
        </p>

        <div
          className="ss-neu-inset"
          style={{
            padding: 14,
            textAlign: 'left',
            fontSize: 13,
            color: 'var(--text-secondary)',
            marginBottom: 20,
          }}
        >
          <div>
            <strong>Account:</strong> {user?.displayName || user?.identifier || 'Unknown'}
          </div>
          <div style={{ marginTop: 4 }}>
            <strong>Note:</strong> Role authorization is enforced by backend services once connected;
            only <code style={{ fontFamily: 'var(--font-mono)' }}>ASHA_WORKER</code> is currently enabled.
          </div>
        </div>

        <Button
          variant="secondary"
          fullWidth
          onClick={() => void logout()}
          leftIcon={<LogOut size={16} />}
        >
          Sign Out
        </Button>
      </Card>
    </div>
  );
};
