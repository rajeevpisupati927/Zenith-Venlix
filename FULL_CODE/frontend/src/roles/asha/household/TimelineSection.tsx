import React, { useMemo, useState } from 'react';
import { CheckCircle2, Cloud, MessageSquare } from 'lucide-react';
import { FollowupNoteOut, VisitItemOut } from '../../../types/domain';
import { formatDay, formatTime } from '../../../utils/formatDate';
import { formatVisitName } from '../../../utils/visitNames';
import {
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ListRow,
  TechnicalDetails,
} from '../../../components/common';

interface TimelineSectionProps {
  dueItems: VisitItemOut[];
  followupNotes: FollowupNoteOut[];
}

type TimelineFilter = 'all' | 'visits' | 'notes';

interface TimelineEvent {
  id: string;
  kind: 'visit' | 'note';
  dayLabel: string;
  timestamp: string;
  title: string;
  subtitle?: string;
  pendingSync: boolean;
  count: number;
  rawDetails: Record<string, string | undefined>;
}

export const TimelineSection: React.FC<TimelineSectionProps> = ({
  dueItems,
  followupNotes,
}) => {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(10);
  const [selectedEvent, setSelectedEvent] = useState<TimelineEvent | null>(null);

  const groupedByDay = useMemo(() => {
    const raw: TimelineEvent[] = [];

    for (const item of dueItems) {
      if (!item.completed_at) continue;
      raw.push({
        id: `visit-${item.member_id}-${item.due_item}`,
        kind: 'visit',
        dayLabel: formatDay(item.completed_at),
        timestamp: item.completed_at,
        title: `Visit done · ${item.member_name}`,
        subtitle: formatVisitName(item.due_item),
        pendingSync: true,
        count: 1,
        rawDetails: {
          member_id: item.member_id,
          rule_id: item.rule_id,
          timestamp: item.completed_at,
        },
      });
    }

    for (const note of followupNotes) {
      raw.push({
        id: `note-${note.note_id}`,
        kind: 'note',
        dayLabel: formatDay(note.created_at),
        timestamp: note.created_at,
        title: 'Note added',
        subtitle: note.note_text,
        pendingSync: false,
        count: 1,
        rawDetails: {
          note_id: note.note_id,
          member_id: note.member_id ?? undefined,
          note_language: note.note_language,
          timestamp: note.created_at,
        },
      });
    }

    raw.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const filtered =
      filter === 'all'
        ? raw
        : raw.filter((e) => (filter === 'visits' ? e.kind === 'visit' : e.kind === 'note'));

    // Collapse identical consecutive note events on the same day
    const collapsed: TimelineEvent[] = [];
    for (const ev of filtered) {
      const prev = collapsed[collapsed.length - 1];
      if (
        prev &&
        prev.kind === 'note' &&
        ev.kind === 'note' &&
        prev.dayLabel === ev.dayLabel &&
        prev.title === ev.title
      ) {
        prev.count += 1;
      } else {
        collapsed.push({ ...ev });
      }
    }

    const sliced = collapsed.slice(0, visibleLimit);
    const groups = new Map<string, TimelineEvent[]>();
    for (const ev of sliced) {
      const list = groups.get(ev.dayLabel);
      if (list) list.push(ev);
      else groups.set(ev.dayLabel, [ev]);
    }
    return { groups: Array.from(groups.entries()), totalCount: collapsed.length };
  }, [dueItems, followupNotes, filter, visibleLimit]);

  const filterChips: { key: TimelineFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'visits', label: 'Visits' },
    { key: 'notes', label: 'Notes' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div role="tablist" aria-label="Filter timeline" className="ss-chips-row">
        {filterChips.map((c) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={filter === c.key}
            onClick={() => setFilter(c.key)}
            className={`ss-btn ss-btn-sm ${filter === c.key ? 'ss-btn-primary' : 'ss-btn-secondary'}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {groupedByDay.groups.length === 0 ? (
        <EmptyState
          title="No recorded activity yet"
          description="Completed visits and follow-up notes for this household appear here."
        />
      ) : (
        groupedByDay.groups.map(([day, events]) => (
          <div key={day} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', paddingInline: 4 }}>
              {day}
            </div>
            <Card padding={0} className="ss-list-card">
              {events.map((ev, idx) => (
                <ListRow
                  key={ev.id}
                  leading={
                    ev.kind === 'visit' ? (
                      <CheckCircle2 size={20} strokeWidth={1.75} style={{ color: 'var(--status-success-fg)' }} />
                    ) : (
                      <MessageSquare size={20} strokeWidth={1.75} />
                    )
                  }
                  title={ev.count > 1 ? `${ev.title} ×${ev.count}` : ev.title}
                  subtitle={ev.count === 1 ? ev.subtitle : undefined}
                  trailing={
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 12.5 }}>
                      {ev.pendingSync && <Cloud size={15} strokeWidth={1.75} aria-label="Waiting to sync" />}
                      <span className="ss-date-nowrap">{formatTime(ev.timestamp)}</span>
                    </span>
                  }
                  divider={idx < events.length - 1}
                  onClick={() => setSelectedEvent(ev)}
                />
              ))}
            </Card>
          </div>
        ))
      )}

      {groupedByDay.totalCount > visibleLimit && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setVisibleLimit((v) => v + 10)}
        >
          Show more ({groupedByDay.totalCount - visibleLimit} remaining)
        </Button>
      )}

      <BottomSheet
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent ? (selectedEvent.count > 1 ? `${selectedEvent.title} ×${selectedEvent.count}` : selectedEvent.title) : ''}
        subtitle={selectedEvent ? `${selectedEvent.dayLabel} · ${formatTime(selectedEvent.timestamp)}` : undefined}
      >
        {selectedEvent && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {selectedEvent.subtitle && (
              <p style={{ fontSize: 14.5, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                {selectedEvent.subtitle}
              </p>
            )}
            <TechnicalDetails>
              {Object.entries(selectedEvent.rawDetails)
                .filter(([, val]) => Boolean(val))
                .map(([k, val]) => (
                  <div key={k}>
                    {k}: <code>{val}</code>
                  </div>
                ))}
            </TechnicalDetails>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
