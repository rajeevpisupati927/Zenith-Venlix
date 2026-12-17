import React from 'react';
import { NavLink } from 'react-router-dom';
import { RoleDashboardConfig } from '../../roles/roleRegistry';
import { NavIcon } from './NavIcon';

interface BottomNavigationProps {
  roleConfig: RoleDashboardConfig;
  hidden?: boolean;
}

export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  roleConfig,
  hidden = false,
}) => {
  // Show the primary 5 field-worker items on mobile bottom bar; Profile is also in the Header
  const mobileItems = roleConfig.navItems.slice(0, 5);
  if (hidden) return null;

  return (
    <nav className="ss-bottom-nav" aria-label="Mobile navigation">
      {mobileItems.map((item) => (
        <NavLink
          key={item.id}
          to={item.path}
          title={item.label}
          className={({ isActive }) =>
            `ss-bottom-nav-link ${isActive ? 'ss-bottom-nav-link-active' : ''}`.trim()
          }
          style={{ flex: 1, minWidth: 0 }}
        >
          {({ isActive }) => (
            <>
              <span
                style={{
                  display: 'inline-flex',
                  color: !isActive && item.iconKey === 'ai' ? 'var(--ai-accent)' : 'currentColor',
                }}
              >
                <NavIcon iconKey={item.iconKey} size={19} />
              </span>
              <span
                style={{
                  lineHeight: 1.1,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                }}
              >
                {item.mobileLabel}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
};
