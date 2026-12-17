import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { DataQualityFlag } from '../../types/domain';

interface DataQualityFlagsPanelProps {
  flags?: DataQualityFlag[];
}

export const DataQualityFlagsPanel: React.FC<DataQualityFlagsPanelProps> = ({ flags }) => {
  if (!flags || flags.length === 0) {
    return null;
  }

  return (
    <div
      className="ss-neu-inset"
      style={{
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        border: '1px solid var(--priority-3-border, var(--border-subtle))',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: 'var(--text-heading)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <AlertTriangle size={14} />
          Data-Quality Warnings ({flags.length})
        </span>
        <span className="ss-badge ss-badge-p3" style={{ fontSize: 11 }}>
          Operational Validation Only
        </span>
      </div>

      <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: 0 }}>
        These flags highlight missing, conflicting, or unverified register entries without altering clinical danger classifications.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {flags.map((flag, idx) => (
          <div
            key={`${flag.flag_type}-${flag.field}-${idx}`}
            style={{
              padding: '7px 9px',
              borderRadius: 8,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
              fontSize: 12.5,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span
                className={flag.severity === 'warning' ? 'ss-badge ss-badge-p3' : 'ss-badge ss-badge-neutral'}
                style={{ fontSize: 10.5, padding: '2px 6px' }}
              >
                {flag.severity === 'warning' ? <AlertTriangle size={10} /> : <Info size={10} />}
                {flag.flag_type}
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-muted)' }}>
                {flag.field}
              </span>
              {flag.raw_value && (
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-secondary)' }}>
                  raw: "{flag.raw_value}"
                </span>
              )}
            </div>
            <div style={{ color: 'var(--text-primary)' }}>{flag.message}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
