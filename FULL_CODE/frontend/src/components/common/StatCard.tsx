import React from 'react';
import { Card } from './Card';

export interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  highlight?: 'navy' | 'ocean' | 'cyan' | 'neutral';
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  highlight = 'ocean',
  onClick,
}) => {
  const iconBgMap: Record<NonNullable<StatCardProps['highlight']>, string> = {
    navy: 'var(--btn-primary-bg)',
    ocean: 'var(--palette-ocean-blue)',
    cyan: 'var(--accent-soft-bg)',
    neutral: 'var(--bg-surface-muted)',
  };

  const iconColorMap: Record<NonNullable<StatCardProps['highlight']>, string> = {
    navy: 'var(--btn-primary-text)',
    ocean: 'var(--btn-primary-text)',
    cyan: 'var(--text-heading)',
    neutral: 'var(--text-secondary)',
  };

  return (
    <Card
      interactive={Boolean(onClick)}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>{label}</span>
        {icon && (
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: iconBgMap[highlight],
              color: iconColorMap[highlight],
              flexShrink: 0,
            }}
          >
            {icon}
          </span>
        )}
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-heading)', lineHeight: 1.1 }}>
        {value}
      </div>
      {subtitle && (
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{subtitle}</div>
      )}
    </Card>
  );
};
