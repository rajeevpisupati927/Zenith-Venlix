import React from 'react';
import { Link } from 'react-router-dom';

export interface SectionHeaderProps {
  title: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionTo?: string;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  actionLabel,
  onAction,
  actionTo,
  action,
  className = '',
}) => {
  return (
    <div className={`ss-section-hdr ${className}`.trim()}>
      <h2 className="ss-section-hdr-title">{title}</h2>
      {action ? (
        action
      ) : actionTo && actionLabel ? (
        <Link to={actionTo} className="ss-section-hdr-action">
          {actionLabel}
        </Link>
      ) : onAction && actionLabel ? (
        <button type="button" onClick={onAction} className="ss-section-hdr-action">
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
};
