import { UserRole } from '../types/domain';

export interface RoleNavItem {
  id: string;
  label: string;
  mobileLabel: string;
  path: string;
  iconKey: 'overview' | 'visits' | 'households' | 'maps' | 'ai' | 'alerts' | 'profile';
}

export interface RoleDashboardConfig {
  role: UserRole;
  displayName: string;
  basePath: string;
  defaultPath: string;
  navItems: RoleNavItem[];
}

/**
 * Configuration-based role registry.
 * Only confirmed roles are registered here. Currently ASHA_WORKER is the only confirmed role.
 * Future roles can be registered without modifying Login or Auth infrastructure.
 */
export const ROLE_REGISTRY: Record<string, RoleDashboardConfig> = {
  ASHA_WORKER: {
    role: 'ASHA_WORKER',
    displayName: 'ASHA Worker',
    basePath: '/asha',
    defaultPath: '/asha/overview',
    navItems: [
      {
        id: 'overview',
        label: 'Overview',
        mobileLabel: 'Home',
        path: '/asha/overview',
        iconKey: 'overview',
      },
      {
        id: 'visits',
        label: 'Visit List',
        mobileLabel: 'Visits',
        path: '/asha/visits',
        iconKey: 'visits',
      },
      {
        id: 'households',
        label: 'Households',
        mobileLabel: 'Houses',
        path: '/asha/households',
        iconKey: 'households',
      },
      {
        id: 'field-maps',
        label: 'Field Maps & Routes',
        mobileLabel: 'Maps',
        path: '/asha/field-maps',
        iconKey: 'maps',
      },
      {
        id: 'alerts',
        label: 'Alerts & Refusals',
        mobileLabel: 'Alerts',
        path: '/asha/alerts',
        iconKey: 'alerts',
      },
      {
        id: 'profile',
        label: 'Profile & Settings',
        mobileLabel: 'Profile',
        path: '/asha/profile',
        iconKey: 'profile',
      },
    ],
  },
};

export function resolveRoleConfig(role: string | undefined | null): RoleDashboardConfig | null {
  if (!role) return null;
  return ROLE_REGISTRY[role] ?? null;
}
