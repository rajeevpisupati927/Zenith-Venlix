import React from 'react';
import { NavLink } from 'react-router-dom';
import { HeartHandshake, LogOut } from 'lucide-react';
import { RoleDashboardConfig } from '../../roles/roleRegistry';
import { AuthUser } from '../../types/domain';
import { NavIcon } from './NavIcon';
import { Button } from '../common';

interface SidebarProps {
  roleConfig: RoleDashboardConfig;
  user: AuthUser;
  onLogout: () => void;
  isDevelopmentFixture: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  roleConfig,
  user,
  onLogout,
  isDevelopmentFixture,
}) => {
  return (
    <aside className="ss-sidebar" aria-label="Primary navigation">
      {/* Brand */}
      <div
        style={{
          padding: '18px 18px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: 'var(--accent-gradient)',
            color: 'var(--text-on-brand)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <HeartHandshake size={21} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--text-heading)' }}>
            Swasthya Saathi
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            {roleConfig.displayName} Portal
          </div>
        </div>
      </div>

      {/* Nav Links */}
      <nav style={{ flex: 1, padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {roleConfig.navItems.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            style={({ isActive }) => ({
              display: 'flex',
              alignItems: 'center',
              gap: 11,
              padding: '10px 13px',
              minHeight: 44,
              borderRadius: 12,
              fontWeight: isActive ? 700 : 500,
              fontSize: 14,
              textDecoration: 'none',
              color: isActive ? 'var(--text-on-brand)' : 'var(--text-secondary)',
              background: isActive ? 'var(--accent-gradient)' : 'transparent',
              boxShadow: isActive ? '0 4px 12px rgba(0, 119, 182, 0.22)' : 'none',
              transition: 'all var(--transition-fast)',
            })}
          >
            <NavIcon iconKey={item.iconKey} size={18} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer User Card */}
      <div
        style={{
          padding: 14,
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          className="ss-neu-inset"
          style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 3 }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-heading)' }}>
            {user.displayName}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            {user.ashaId || user.role}
            {isDevelopmentFixture ? ' · Dev Fixture' : ''}
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          fullWidth
          onClick={onLogout}
          leftIcon={<LogOut size={15} />}
          style={{ justifyContent: 'flex-start' }}
        >
          Sign Out
        </Button>
      </div>
    </aside>
  );
};
