import React from 'react';

export type StatusChipVariant = 'danger' | 'warn' | 'success' | 'neutral' | 'info';

export interface StatusChipProps {
  variant?: StatusChipVariant;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({
  variant = 'neutral',
  dot = false,
  children,
  className = '',
}) => {
  return (
    <span className={`ss-status-chip ss-status-chip--${variant} ${className}`.trim()}>
      {dot && <span className="ss-status-chip-dot" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
};
