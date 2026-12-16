import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Database, User } from 'lucide-react';
import { AuthUser } from '../../types/domain';
import { AppLogo, ThemeToggle } from '../common';

interface HeaderProps {
  title: string;
  user: AuthUser;
  isDevelopmentFixture: boolean;
  isOfflineSqlite?: boolean;
  operationalDate: string;
  isDevDateOverride?: boolean;
  profilePath: string;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  user,
  isDevelopmentFixture,
  isOfflineSqlite = true,
  operationalDate,
  isDevDateOverride = false,
  profilePath,
}) => {
  return (
    <header className="ss-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <AppLogo size={34} className="ss-mobile-brand-dot" />
        <div style={{ minWidth: 0 }}>
          <h1
            style={{
              fontSize: 17,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {title}
          </h1>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <span
          className={isDevDateOverride ? 'ss-badge ss-badge-p3' : 'ss-badge ss-badge-soft'}
          title={
            isDevDateOverride
              ? 'Dev evaluation reference date override active'
              : 'Device local calendar date'
          }
          style={{ display: 'inline-flex' }}
        >
          <Calendar size={12} />
          <span>{operationalDate}</span>
        </span>

        <span
          className={isDevelopmentFixture ? 'ss-badge ss-badge-p3' : 'ss-badge ss-badge-p2'}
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
            {isDevelopmentFixture ? 'Dev Fixtures' : isOfflineSqlite ? 'Offline SQLite' : 'Live API'}
          </span>
        </span>

        <ThemeToggle compact />

        <Link
          to={profilePath}
          aria-label={`Profile (${user.displayName})`}
          className="ss-btn ss-btn-secondary ss-btn-sm"
          style={{ minWidth: 40, padding: '6px 10px', textDecoration: 'none' }}
        >
          <User size={16} />
        </Link>
      </div>
    </header>
  );
};
