import React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { FollowupNoteOut } from '../../../types/domain';
import { formatDay, formatTime } from '../../../utils/formatDate';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Input,
  SectionHeader,
  TechnicalDetails,
  VoiceNoteControl,
} from '../../../components/common';

interface NotesSectionProps {
  isOfflineSqlite: boolean;
  notes: FollowupNoteOut[];
  noteText: string;
  saving: boolean;
  feedback: { kind: 'success' | 'error'; message: string } | null;
  noteInputRef?: React.RefObject<HTMLInputElement | null>;
  onChangeText: (val: string) => void;
  onSave: () => void;
}

export const NotesSection: React.FC<NotesSectionProps> = ({
  isOfflineSqlite,
  notes,
  noteText,
  saving,
  feedback,
  noteInputRef,
  onChangeText,
  onSave,
}) => {
  return (
    <Card padding={16} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SectionHeader title={`Notes (${notes.length})`} />

      {!isOfflineSqlite ? (
        <EmptyState
          icon={<MessageSquarePlus size={20} strokeWidth={1.75} />}
          title="Notes save locally on the phone"
          description="Switch to offline mode in More > Sync and review to record household follow-up notes."
        />
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <Input
                ref={noteInputRef}
                placeholder="Type or dictate follow-up note..."
                aria-label="Household follow-up note"
                value={noteText}
                onChange={(e) => onChangeText(e.target.value)}
              />
            </div>
            <Button
              size="sm"
              variant="primary"
              loading={saving}
              disabled={!noteText.trim() || saving}
              onClick={onSave}
            >
              Save note
            </Button>
          </div>

          <VoiceNoteControl
            currentValue={noteText}
            onInsertTranscript={onChangeText}
            disabled={saving}
          />

          {feedback && (
            <Banner variant={feedback.kind === 'error' ? 'danger' : 'info'}>
              {feedback.message}
            </Banner>
          )}

          {notes.length > 0 && (
            <div className="ss-divider-list">
              {notes.map((n) => (
                <div key={n.note_id} className="ss-divider-row">
                  <div style={{ fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                    {n.note_text}
                  </div>
                  <div className="ss-date-nowrap" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {n.member_name ? `${n.member_name} · ` : ''}
                    {formatDay(n.created_at)} · {formatTime(n.created_at)}
                  </div>
                  <TechnicalDetails>
                    <div>Note ID: <code>{n.note_id}</code></div>
                    <div>Language: <code>{n.note_language}</code></div>
                    <div>Timestamp: <code>{n.created_at}</code></div>
                  </TechnicalDetails>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
};
