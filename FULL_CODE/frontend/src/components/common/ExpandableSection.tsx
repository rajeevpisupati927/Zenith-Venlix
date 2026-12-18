import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export interface ExpandableSectionProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: (nextExpanded: boolean) => void;
  children: React.ReactNode;
  variant?: 'card' | 'inset';
}

/**
 * Reusable accessible progressive disclosure container.
 * Renders a compact summary trigger at Level 1 and smoothly reveals Level 2 details on demand.
 */
export const ExpandableSection: React.FC<ExpandableSectionProps> = ({
  title,
  subtitle,
  badge,
  icon,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onToggle,
  children,
  variant = 'inset',
}) => {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const panelId = useId();

  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const handleToggle = () => {
    const next = !isExpanded;
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onToggle?.(next);
  };

  const containerClass = variant === 'card' ? 'ss-card' : 'ss-neu-inset';

  return (
    <div className={containerClass} style={{ padding: '10px 14px' }}>
      <button
        type="button"
        className="ss-disclosure-trigger"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={handleToggle}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          {icon && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-primary)',
                flexShrink: 0,
              }}
            >
              {icon}
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: 'var(--text-heading)',
                overflowWrap: 'break-word',
                wordBreak: 'normal',
              }}
            >
              {title}
            </div>
            {subtitle && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {badge}
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 28,
              height: 28,
              borderRadius: 8,
              color: 'var(--text-secondary)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
            aria-hidden="true"
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </div>
      </button>

      <div
        id={panelId}
        className="ss-disclosure-panel"
        data-open={isExpanded ? 'true' : 'false'}
        aria-hidden={!isExpanded}
      >
        <div className="ss-disclosure-inner">
          <div
            style={{
              paddingTop: 12,
              marginTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
