import { UserRole } from '../types/domain';

import { t } from '../i18n/strings';

export interface RoleNavItem {
  id: string;
  label: string;
  mobileLabel: string;
  path: string;
  iconKey: 'overview' | 'visits' | 'households' | 'maps' | 'ai' | 'medicine' | 'alerts' | 'more' | 'profile';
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
        label: t('nav.today'),
        mobileLabel: t('nav.today'),
        path: '/asha/overview',
        iconKey: 'overview',
      },
      {
        id: 'households',
        label: t('nav.households'),
        mobileLabel: 'Houses',
        path: '/asha/households',
        iconKey: 'households',
      },
      {
        id: 'maps',
        label: t('nav.mapAndRoutes'),
        mobileLabel: 'Maps',
        path: '/asha/field-maps',
        iconKey: 'maps',
      },
      {
        id: 'alerts',
        label: t('nav.alerts'),
        mobileLabel: t('nav.alerts'),
        path: '/asha/alerts',
        iconKey: 'alerts',
      },
      {
        id: 'more',
        label: t('nav.more'),
        mobileLabel: t('nav.more'),
        path: '/asha/more',
        iconKey: 'more',
      },
    ],
  },
};

export function resolveRoleConfig(role: string | undefined | null): RoleDashboardConfig | null {
  if (!role) return null;
  return ROLE_REGISTRY[role] ?? null;
}
