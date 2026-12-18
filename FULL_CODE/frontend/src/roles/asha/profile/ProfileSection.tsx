import React from 'react';
import { LogOut, UserCheck } from 'lucide-react';
import { AuthSession, AuthUser } from '../../../types/domain';
import { formatDay } from '../../../utils/formatDate';
import { Button, Card, TechnicalDetails } from '../../../components/common';

interface ProfileSectionProps {
  user: AuthUser | null;
  session: AuthSession | null;
  onLogout: () => void;
}

export const ProfileSection: React.FC<ProfileSectionProps> = ({
  user,
  session,
  onLogout,
}) => {
  const villages = user?.assignedVillages?.join(', ') || 'Not assigned';
  const signedUntil = session?.expiresAt
    ? `Signed in on this phone until ${formatDay(session.expiresAt)}`
    : session?.source === 'offline_sqlite'
      ? 'Signed in offline on this phone'
      : 'Signed in';

  return (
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
            <h2 style={{ font: 'var(--text-title)', color: 'var(--text-heading)' }}>
              {user?.displayName || 'ASHA Worker'}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {signedUntil}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={onLogout}
          leftIcon={<LogOut size={16} strokeWidth={1.75} />}
        >
          Sign out
        </Button>
      </div>

      <div className="ss-inner-section">
        <div className="ss-kv-grid">
          <div>
            <div className="ss-kv-label">ASHA ID</div>
            <div className="ss-kv-value">{user?.ashaId || 'Not assigned'}</div>
          </div>
          <div>
            <div className="ss-kv-label">Assigned villages</div>
            <div className="ss-kv-value">{villages}</div>
          </div>
        </div>
      </div>

      <TechnicalDetails label="Session details">
        <div>Identifier: <code>{user?.identifier}</code></div>
        <div>Role: <code>{user?.role}</code></div>
        {session?.issuedAt && <div>Issued: <code>{session.issuedAt}</code></div>}
        {session?.expiresAt && <div>Expires: <code>{session.expiresAt}</code></div>}
        <div>
          Frontend role routing is for UI organization only; authorization is enforced by backend services.
        </div>
      </TechnicalDetails>
    </Card>
  );
};
