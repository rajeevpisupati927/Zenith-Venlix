import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, User } from 'lucide-react';
import { AuthUser, SyncStatusSummary } from '../../types/domain';
import { AppLogo } from '../common';
import { SyncStatusIcon } from './SyncStatusIcon';

interface HeaderProps {
  title: string;
  user: AuthUser;
  isDevelopmentFixture?: boolean;
  isOfflineSqlite?: boolean;
  operationalDate?: string;
  isDevDateOverride?: boolean;
  syncSummary?: SyncStatusSummary | null;
  syncing?: boolean;
  profilePath: string;
  backTo?: string;
  backLabel?: string;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  user,
  syncSummary = null,
  syncing = false,
  profilePath,
  backTo,
  backLabel = 'Back',
}) => {
  const location = useLocation();
  const isProfileActive = location.pathname.startsWith(profilePath);

  return (
    <header className="ss-header">
      <div className="ss-header-left">
        {backTo ? (
          <Link to={backTo} className="ss-header-icon-btn" aria-label={backLabel}>
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : (
          <AppLogo size={32} className="ss-mobile-brand-dot" />
        )}
        <h1 className="ss-header-title">{title}</h1>
      </div>

      <div className="ss-header-actions">
        <SyncStatusIcon
          syncSummary={syncSummary}
          syncing={syncing}
          to={`${profilePath}#sync`}
        />

        <Link
          to={profilePath}
          aria-label={`Profile (${user.displayName})`}
          aria-current={isProfileActive ? 'page' : undefined}
          className={`ss-header-avatar ${isProfileActive ? 'ss-header-avatar--active' : ''}`.trim()}
        >
          <User size={20} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
};
