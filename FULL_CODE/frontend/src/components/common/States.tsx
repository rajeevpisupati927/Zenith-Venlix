import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';

export const LoadingSkeleton: React.FC<{ rows?: number; height?: number }> = ({
  rows = 4,
  height = 76,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="ss-skeleton" style={{ height, width: '100%' }} />
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, description, icon, action }) => (
  <Card style={{ textAlign: 'center', padding: '32px 20px' }}>
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: 12,
        background: 'var(--accent-soft-bg)',
        color: 'var(--text-heading)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
      }}
    >
      {icon || <Inbox size={20} strokeWidth={1.75} />}
    </div>
    <h3 style={{ fontSize: 16, marginBottom: description ? 6 : 0 }}>{title}</h3>
    {description && (
      <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 420, margin: '0 auto' }}>
        {description}
      </p>
    )}
    {action && <div style={{ marginTop: 16 }}>{action}</div>}
  </Card>
);

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to load data', message, onRetry }) => (
  <Card
    style={{
      padding: 22,
      borderColor: 'var(--priority-1-border)',
      background: 'var(--priority-1-surface)',
    }}
    role="alert"
  >
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: 'var(--priority-1-bg)',
          color: 'var(--priority-1-text)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <AlertCircle size={20} />
      </div>
      <div style={{ flex: 1, minWidth: 200 }}>
        <h3 style={{ fontSize: 16, marginBottom: 4 }}>{title}</h3>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{message}</p>
        {onRetry && (
          <div style={{ marginTop: 12 }}>
            <Button variant="secondary" size="sm" onClick={onRetry} leftIcon={<RefreshCw size={14} />}>
              Retry
            </Button>
          </div>
        )}
      </div>
    </div>
  </Card>
);
