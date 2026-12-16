import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Database, HeartHandshake, User } from 'lucide-react';
import { AuthUser } from '../../types/domain';
import { ThemeToggle } from '../common';

interface HeaderProps {
  title: string;
  user: AuthUser;
  isDevelopmentFixture: boolean;
  profilePath: string;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  user,
  isDevelopmentFixture,
  profilePath,
}) => {
  return (
    <header className="ss-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <span
          className="ss-mobile-brand-dot"
          style={{
            width: 32,
            height: 32,
            borderRadius: 9,
            background: 'var(--accent-gradient)',
            color: 'var(--text-on-brand)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <HeartHandshake size={17} />
        </span>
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
          className="ss-badge ss-badge-soft"
          title="Backend fixed reference date for Chandrapuri Block"
          style={{ display: 'inline-flex' }}
        >
          <Calendar size={12} />
          <span>2026-10-26</span>
        </span>

        <span
          className={isDevelopmentFixture ? 'ss-badge ss-badge-p3' : 'ss-badge ss-badge-p2'}
          title={
            isDevelopmentFixture
              ? 'Using clearly labelled development fixtures'
              : 'Connected to live API endpoints'
          }
        >
          <Database size={12} />
          <span>{isDevelopmentFixture ? 'Dev Fixtures' : 'Live API'}</span>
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
