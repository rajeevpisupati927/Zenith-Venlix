import React from 'react';
import { ArrowUpRight, Info, ShieldBan } from 'lucide-react';
import { RefusalCardData } from '../../types/domain';
import { Card } from '../common';

interface RefusalCardProps {
  data: RefusalCardData;
}

/**
 * Reusable Refusal Card with flexible schema support.
 * Displays backend refusal / out-of-scope redirect information without
 * implementing frontend refusal-classification rules.
 */
export const RefusalCard: React.FC<RefusalCardProps> = ({ data }) => {
  return (
    <Card
      padding={16}
      style={{
        border: '1px solid var(--accent-soft-border)',
        background: 'var(--accent-gradient-soft)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              background: 'var(--priority-2-bg)',
              color: 'var(--priority-2-text)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldBan size={16} />
          </span>
          <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
            {data.reason_label || 'Out-of-Scope Guidance Redirect'}
          </strong>
        </div>

        {data.isDevelopmentFixture && (
          <span className="ss-badge ss-badge-p3">UI Preview</span>
        )}
      </div>

      {data.query_text && (
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
          <strong>Query:</strong> {data.query_text}
        </div>
      )}

      <p style={{ fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
        {data.message}
      </p>

      {data.redirect_to && (
        <div
          className="ss-neu-inset"
          style={{
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            color: 'var(--text-heading)',
            fontWeight: 600,
          }}
        >
          <ArrowUpRight size={15} />
          <span>Redirect to: {data.redirect_to}</span>
        </div>
      )}

      {(data.cited_section_ids?.length || data.extra_fields) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {data.cited_section_ids?.map((id) => (
            <span key={id} className="ss-badge ss-badge-soft">
              {id}
            </span>
          ))}
          {data.extra_fields &&
            Object.entries(data.extra_fields).map(([key, val]) => (
              <span key={key} className="ss-badge ss-badge-neutral">
                <Info size={11} />
                {key}: {String(val)}
              </span>
            ))}
        </div>
      )}
    </Card>
  );
};
