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
          className={({ isActive }) =>
            `ss-bottom-nav-link ${isActive ? 'ss-bottom-nav-link-active' : ''}`.trim()
          }
        >
          <NavIcon iconKey={item.iconKey} size={19} />
          <span>{item.mobileLabel}</span>
        </NavLink>
      ))}
    </nav>
  );
};
