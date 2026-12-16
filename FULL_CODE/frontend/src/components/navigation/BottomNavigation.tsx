import React from 'react';
import { NavLink } from 'react-router-dom';
import { RoleDashboardConfig } from '../../roles/roleRegistry';
import { NavIcon } from './NavIcon';

interface BottomNavigationProps {
  roleConfig: RoleDashboardConfig;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({ roleConfig }) => {
  // Show the primary 5 field-worker items on mobile bottom bar; Profile is also in the Header
  const mobileItems = roleConfig.navItems.slice(0, 5);

  return (
    <nav className="ss-bottom-nav" aria-label="Mobile navigation">
      {mobileItems.map((item) => (
        <NavLink
          key={item.id}
          to={item.path}
          style={({ isActive }) => ({
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            minWidth: 54,
            minHeight: 48,
            padding: '4px 8px',
            borderRadius: 12,
            textDecoration: 'none',
            fontSize: 11,
            fontWeight: isActive ? 700 : 500,
            color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
            background: isActive ? 'var(--accent-soft-bg)' : 'transparent',
            transition: 'all var(--transition-fast)',
          })}
        >
          <NavIcon iconKey={item.iconKey} size={19} />
          <span>{item.mobileLabel}</span>
        </NavLink>
      ))}
    </nav>
  );
};
