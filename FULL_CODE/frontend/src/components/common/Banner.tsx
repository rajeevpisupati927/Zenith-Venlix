import React from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';

export type BannerVariant = 'info' | 'warn' | 'danger';

export interface BannerProps {
  variant?: BannerVariant;
  icon?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  role?: 'status' | 'alert';
}

const DEFAULT_ICON: Record<BannerVariant, React.ReactNode> = {
  info: <Info size={20} strokeWidth={1.75} />,
  warn: <AlertTriangle size={20} strokeWidth={1.75} />,
  danger: <AlertCircle size={20} strokeWidth={1.75} />,
};

export const Banner: React.FC<BannerProps> = ({
  variant = 'info',
  icon,
  children,
  action,
  className = '',
  role,
}) => {
  const effectiveRole = role ?? (variant === 'danger' ? 'alert' : 'status');
  return (
    <div className={`ss-banner ss-banner--${variant} ${className}`.trim()} role={effectiveRole}>
      <span className="ss-banner-icon" aria-hidden="true">
        {icon || DEFAULT_ICON[variant]}
      </span>
      <span className="ss-banner-text">{children}</span>
      {action && <span className="ss-banner-action">{action}</span>}
    </div>
  );
};
