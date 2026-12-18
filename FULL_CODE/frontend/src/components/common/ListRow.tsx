import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export type ListRowEdge = 'danger' | 'warn' | 'none';

export interface ListRowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  caption?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  edge?: ListRowEdge;
  onClick?: () => void;
  to?: string;
  ariaLabel?: string;
  className?: string;
  divider?: boolean;
}

export const ListRow: React.FC<ListRowProps> = ({
  leading,
  title,
  subtitle,
  caption,
  trailing,
  showChevron = false,
  edge = 'none',
  onClick,
  to,
  ariaLabel,
  className = '',
  divider = true,
}) => {
  const classes = [
    'ss-list-row',
    edge !== 'none' ? `ss-list-row--edge-${edge}` : '',
    divider ? 'ss-list-row--divider' : '',
    onClick || to ? 'ss-list-row--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {leading && (
        <span className="ss-list-row-leading" aria-hidden="true">
          {leading}
        </span>
      )}
      <span className="ss-list-row-body">
        <span className="ss-list-row-title">{title}</span>
        {subtitle && <span className="ss-list-row-subtitle">{subtitle}</span>}
        {caption && <span className="ss-list-row-caption">{caption}</span>}
      </span>
      {(trailing || showChevron) && (
        <span className="ss-list-row-trailing">
          {trailing}
          {showChevron && (
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" className="ss-list-row-chevron" />
          )}
        </span>
      )}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} aria-label={ariaLabel}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes} aria-label={ariaLabel}>
        {content}
      </button>
    );
  }

  return <div className={classes}>{content}</div>;
};
