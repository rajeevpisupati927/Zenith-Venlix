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
                className="ss-bottom-nav-pill"
                style={{
                  color: item.iconKey === 'ai' ? 'var(--ai-accent)' : 'currentColor',
                }}
              >
                <NavIcon iconKey={item.iconKey} size={20} />
              </span>
              <span
                style={{
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                  color: isActive ? 'var(--bottom-nav-active-fg)' : 'currentColor',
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
