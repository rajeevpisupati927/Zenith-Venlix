import React from 'react';
import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n/strings';

export interface TechnicalDetailsProps {
  label?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const TechnicalDetails: React.FC<TechnicalDetailsProps> = ({
  label = t('common.technicalDetails'),
  defaultOpen = false,
  children,
  className = '',
}) => {
  return (
    <details className={`ss-tech-details ${className}`.trim()} open={defaultOpen}>
      <summary className="ss-tech-details-summary">
        <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" className="ss-tech-details-chevron" />
        <span>{label}</span>
      </summary>
      <div className="ss-tech-details-body">{children}</div>
    </details>
  );
};
