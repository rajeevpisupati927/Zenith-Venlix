import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Calendar, Database, RefreshCw, User } from 'lucide-react';
import { AuthUser, SyncStatusSummary } from '../../types/domain';
import { AppLogo, ThemeToggle } from '../common';

interface HeaderProps {
  title: string;
  user: AuthUser;
  isDevelopmentFixture: boolean;
  isOfflineSqlite?: boolean;
  operationalDate: string;
  isDevDateOverride?: boolean;
  syncSummary?: SyncStatusSummary | null;
  syncing?: boolean;
  profilePath: string;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  user,
  isDevelopmentFixture,
  isOfflineSqlite = true,
  operationalDate,
  isDevDateOverride = false,
  syncSummary = null,
  syncing = false,
  profilePath,
}) => {
  const location = useLocation();
  const isProfileActive = location.pathname.startsWith(profilePath);

  const syncBadge = (() => {
    if (!isOfflineSqlite || !syncSummary) return null;
    if (syncing) {
      return { className: 'ss-badge ss-badge-info', label: 'Syncing...', title: 'Synchronizing queued records' };
    }
    if (syncSummary.conflict > 0) {
      return {
        className: 'ss-badge ss-badge-error',
        label: `${syncSummary.conflict} Conflict`,
        title: syncSummary.lastError || 'Sync conflict requires review in Profile',
      };
    }
    if (syncSummary.failed > 0) {
      return {
        className: 'ss-badge ss-badge-error',
        label: `${syncSummary.failed} Sync Err`,
        title: syncSummary.lastError || 'Sync failed — saved locally, retry in Profile',
      };
    }
    if (syncSummary.pending > 0) {
      return {
        className: 'ss-badge ss-badge-warning',
        label: `${syncSummary.pending} Pending`,
        title: 'Saved locally — waiting to sync with backend',
      };
    }
    if (syncSummary.synced > 0) {
      return {
        className: 'ss-badge ss-badge-success',
        label: 'Synced',
        title: 'All queued updates synced with trusted backend',
      };
    }
    return {
      className: 'ss-badge ss-badge-neutral',
      label: 'Local',
      title: 'Saved locally on device — no pending sync items',
    };
  })();

  return (
    <header className="ss-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
        <AppLogo size={32} className="ss-mobile-brand-dot" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1
            style={{
              fontSize: 16.5,
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {title}
          </h1>
        </div>
      </div>

      <div className="ss-header-badges" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <span
          className={`${isDevDateOverride ? 'ss-badge ss-badge-warning' : 'ss-badge ss-badge-info'} ss-header-meta-hide-md`}
          title={
            isDevDateOverride
              ? 'Dev evaluation reference date override active'
              : 'Device local calendar date'
          }
        >
          <Calendar size={12} />
          <span>{operationalDate}</span>
        </span>

        <span
          className={`${isDevelopmentFixture ? 'ss-badge ss-badge-warning' : 'ss-badge ss-badge-info'} ss-header-meta-hide-sm`}
          title={
            isDevelopmentFixture
              ? 'Using clearly labelled development fixtures'
              : isOfflineSqlite
                ? 'Running locally on SQLite data engine'
                : 'Connected to live API endpoints'
          }
        >
          <Database size={12} />
          <span>
            {isDevelopmentFixture ? (
              'Dev Fixtures'
            ) : isOfflineSqlite ? (
              <>
                <span className="ss-hide-xs">Offline </span>SQLite
              </>
            ) : (
              'Live API'
            )}
          </span>
        </span>

        {syncBadge && (
          <Link
            to={profilePath}
            className={syncBadge.className}
            title={syncBadge.title}
            style={{ textDecoration: 'none', minHeight: 30 }}
          >
            <RefreshCw size={11} className={syncing ? 'ss-spin' : undefined} />
            <span>{syncBadge.label}</span>
          </Link>
        )}

        <ThemeToggle compact />

        <Link
          to={profilePath}
          aria-label={`Profile (${user.displayName})`}
          aria-current={isProfileActive ? 'page' : undefined}
          className={`ss-btn ss-btn-sm ${isProfileActive ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
          style={{
            minWidth: 38,
            width: 38,
            height: 36,
            padding: 0,
            textDecoration: 'none',
            borderRadius: 10,
          }}
        >
          <User size={16} />
        </Link>
      </div>
    </header>
  );
};
