import React from 'react';
import { AlertCircle, BookOpen, CheckSquare, FileText, ShieldAlert } from 'lucide-react';
import { VisitExplanation } from '../../types/domain';

interface VisitExplanationPanelProps {
  explanation: VisitExplanation;
}

export const VisitExplanationPanel: React.FC<VisitExplanationPanelProps> = ({ explanation }) => {
  const isDraft = explanation.rule_approval_status !== 'APPROVED';

  return (
    <div
      className="ss-neu-inset"
      style={{
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        border: '1px solid var(--accent-soft-border)',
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
          <FileText size={14} />
          Why This Priority? ({explanation.priority_category})
        </span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className="ss-badge ss-badge-neutral" style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
            {explanation.rule_id} · {explanation.rule_version}
          </span>
          <span
            className={isDraft ? 'ss-badge ss-badge-p3' : 'ss-badge ss-badge-p2'}
            style={{ fontSize: 11 }}
          >
            {isDraft ? <AlertCircle size={11} /> : <CheckSquare size={11} />}
            {explanation.rule_approval_status}
          </span>
          {explanation.requires_human_review && (
            <span className="ss-badge ss-badge-soft" style={{ fontSize: 11 }}>
              <ShieldAlert size={11} />
              Human Review Required
            </span>
          )}
        </div>
      </div>

      <p style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--text-primary)', margin: 0 }}>
        {explanation.human_readable_explanation}
      </p>

      {explanation.triggering_facts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)' }}>
            Triggering Operational Facts:
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {explanation.triggering_facts.map((fact, idx) => (
              <span
                key={`${fact.field}-${idx}`}
                className="ss-badge ss-badge-neutral"
                style={{ fontSize: 11.5, padding: '4px 8px' }}
                title={`Source column: ${fact.source_column}`}
              >
                <strong>{fact.label}:</strong>&nbsp;{fact.value}
              </span>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          fontSize: 11.5,
          color: 'var(--text-muted)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          paddingTop: 4,
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <BookOpen size={11.5} />
          Sections: {explanation.protocol_section_ids.join(', ')}
        </span>
        <span style={{ fontFamily: 'var(--font-mono)' }}>
          Source: {explanation.source_record_ids.visit_key}
        </span>
        <span>Evaluated: {explanation.evaluation_timestamp}</span>
      </div>
    </div>
  );
};
