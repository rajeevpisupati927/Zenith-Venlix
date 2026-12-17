import React from 'react';
import { Clock, Database, History } from 'lucide-react';
import { TimelineEntryOut } from '../../types/domain';
import { Card, EmptyState, ErrorState } from '../common';

interface CareTimelineCardProps {
  title?: string;
  subtitle?: string;
  events: TimelineEntryOut[];
  loading: boolean;
  error: string | null;
}

function syncStatusClass(syncStatus?: string): string {
  if (syncStatus === 'synced') return 'ss-badge ss-badge-p2';
  if (syncStatus === 'conflict' || syncStatus === 'failed') return 'ss-badge ss-badge-p1';
  if (syncStatus === 'pending_sync') return 'ss-badge ss-badge-p3';
  return 'ss-badge ss-badge-neutral';
}

export const CareTimelineCard: React.FC<CareTimelineCardProps> = ({
  title = 'Care & Operational Timeline',
  subtitle = 'Chronological register milestones and persisted local field events.',
  events,
  loading,
  error,
}) => {
  return (
    <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <div>
            <h3 style={{ fontSize: 16.5 }}>{title}</h3>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>{subtitle}</p>
          </div>
        </div>
        <span className="ss-badge ss-badge-neutral">{events.length} events</span>
      </div>

      {error && <ErrorState title="Timeline unavailable" message={error} />}

      {!loading && events.length === 0 ? (
        <EmptyState
          title="No timeline events recorded"
          description="Register milestones, visit completions, follow-up tasks, and notes appear here chronologically."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {events.map((ev) => (
            <div
              key={ev.id}
              className="ss-neu-inset"
              style={{
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong style={{ color: 'var(--text-heading)' }}>{ev.title}</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="ss-badge ss-badge-neutral" style={{ fontSize: 10.5 }}>
                    {ev.source_kind === 'register_milestone' ? (
                      <>
                        <Database size={10} /> Register
                      </>
                    ) : (
                      ev.event_type
                    )}
                  </span>
                  {ev.sync_status && (
                    <span className={syncStatusClass(ev.sync_status)} style={{ fontSize: 10.5 }}>
                      {ev.sync_status}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={11} />
                  {new Date(ev.occurred_at).toLocaleString()}
                </span>
                {ev.member_id && <span>Member: {ev.member_id}</span>}
                {ev.actor_id && <span>Actor: {ev.actor_id}</span>}
              </div>
              {Object.keys(ev.details || {}).length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {Object.entries(ev.details)
                    .filter(([, val]) => val !== null && val !== undefined && val !== '')
                    .map(([k, val]) => `${k}: ${typeof val === 'object' ? JSON.stringify(val) : String(val)}`)
                    .join(' · ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
