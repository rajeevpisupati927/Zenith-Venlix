import React, { useEffect } from 'react';
import { Info } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import { resolveRoleConfig } from '../../roles/roleRegistry';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { BottomNavigation } from './BottomNavigation';
import { FloatingAskAiButton } from './FloatingAskAiButton';
import { t } from '../../i18n/strings';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { isDevelopmentFixture, isOfflineSqlite } = useDataMode();
  const { operationalDate, isDevOverride } = useOperationalDate();
  const { summary: syncSummary, syncing } = useSyncStatus();
  const isKeyboardOpen = useKeyboardOpen();
  const location = useLocation();
  const isChatRoute = location.pathname.includes('/assistant');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('ss-route-chat', isChatRoute);
    return () => {
      document.documentElement.classList.remove('ss-route-chat');
    };
  }, [isChatRoute]);

  if (!user) return null;
  const roleConfig = resolveRoleConfig(user.role);
  if (!roleConfig) return null;

  const isHouseholdDetailRoute = /^\/asha\/households\/[^/]+/.test(location.pathname);

  const activeNav = roleConfig.navItems.find((item) =>
    location.pathname.startsWith(item.path),
  );
  const pageTitle = isChatRoute
    ? t('nav.askAi')
    : isHouseholdDetailRoute
      ? 'Household'
      : location.pathname.startsWith('/asha/visits')
        ? t('nav.allVisits')
        : location.pathname.startsWith('/asha/field-maps')
          ? t('nav.mapAndRoutes')
          : location.pathname.startsWith('/asha/profile')
            ? t('nav.profile')
            : activeNav?.label || 'MedShield';

  return (
    <div className={`ss-shell${isChatRoute ? ' ss-shell--chat' : ''}`}>
      <Sidebar
        roleConfig={roleConfig}
        user={user}
        onLogout={() => void logout()}
        isDevelopmentFixture={isDevelopmentFixture}
      />

      <div className={`ss-main-area${isChatRoute ? ' ss-main-area--chat' : ''}`}>
        <Header
          title={pageTitle}
          user={user}
          isDevelopmentFixture={isDevelopmentFixture}
          isOfflineSqlite={isOfflineSqlite}
          operationalDate={operationalDate}
          isDevDateOverride={isDevOverride}
          syncSummary={syncSummary}
          syncing={syncing}
          profilePath="/asha/profile"
          backTo={isHouseholdDetailRoute ? '/asha/households' : undefined}
          backLabel="Back to households"
        />

        <main className={`ss-content ss-page-enter${isChatRoute ? ' ss-content--chat' : ''}`}>
          {(isDevelopmentFixture || user.isDevelopmentPreview) && (
            <div
              role="note"
              className="ss-neu-inset"
              style={{
                padding: '10px 14px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                borderColor: 'var(--accent-soft-border)',
                background: 'var(--accent-gradient-soft)',
              }}
            >
              <Info size={16} style={{ flexShrink: 0, color: 'var(--text-heading)' }} />
              <span>
                <strong style={{ color: 'var(--text-heading)' }}>Development Mode:</strong>{' '}
                {user.isDevelopmentPreview ? 'Preview session active (non-production auth). ' : ''}
                {isDevelopmentFixture
                  ? 'Displaying clearly labelled development fixtures where backend data/AI services are unavailable.'
                  : 'Connected to live backend endpoints.'}
              </span>
            </div>
          )}

          {children}
        </main>
      </div>

      <FloatingAskAiButton hidden={isChatRoute || isKeyboardOpen} />
      <BottomNavigation roleConfig={roleConfig} hidden={isKeyboardOpen} />
    </div>
  );
};
