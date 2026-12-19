import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useHouseholdDetail, useMemberDetail } from '../../hooks/useHouseholds';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { dataService } from '../../services/data/dataService';
import { FollowupNoteOut, MemberProfileOut, VisitItemOut } from '../../types/domain';
import { t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import {
  Banner,
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  StatusChip,
  TechnicalDetails,
  VoiceNoteControl,
} from '../../components/common';
import { HouseholdSummary } from './household/HouseholdSummary';
import { MembersSection } from './household/MembersSection';
import { DueSection } from './household/DueSection';
import { TimelineSection } from './household/TimelineSection';
import { DocumentsSection } from './household/DocumentsSection';
import { LocationSection } from './household/LocationSection';
import { TasksSection } from './household/TasksSection';
import { NotesSection } from './household/NotesSection';
import { PreVisitBriefSheet } from '../../features/previsit/PreVisitBriefSheet';

type HouseholdSegment = 'members' | 'due' | 'timeline' | 'documents' | 'location' | 'tasks';

const MemberProfileBody: React.FC<{ member: MemberProfileOut }> = ({ member }) => {
  const vaccineEntries = Object.entries(member.child_vaccines || {});
  const tdEntries = Object.entries(member.td_doses || {});

  const hasMaternalInfo =
    member.pregnant === 'Y' ||
    Boolean(member.lmp_date) ||
    Boolean(member.edd) ||
    member.anc_visits_count > 0 ||
    Boolean(member.last_anc_bp) ||
    member.last_hb_gdl !== null ||
    tdEntries.length > 0;

  const hasChildInfo =
    Boolean(member.place_of_delivery) ||
    member.birth_weight_kg !== null ||
    member.hbnc_visits_done.length > 0 ||
    vaccineEntries.length > 0 ||
    member.last_muac_cm !== null;

  const hasNcdInfo =
    Boolean(member.ncd_condition) ||
    Boolean(member.last_bp_reading) ||
    Boolean(member.last_bp_check_date) ||
    member.last_rbs_mg_dl !== null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Relation / Sex</div>
          <strong>
            {member.relation} · {member.sex}
          </strong>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Date of birth</div>
          <strong className="ss-date-nowrap">
            {member.dob ? formatDay(member.dob) : t('status.noDate')}
          </strong>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Age (days)</div>
          <strong>{member.age_days !== null ? member.age_days : 'Not recorded'}</strong>
        </div>
      </section>

      <TechnicalDetails>
        <div>Member ID: <code>{member.member_id}</code></div>
        {member.dob && <div>Raw DOB: <code>{member.dob}</code></div>}
      </TechnicalDetails>

      {hasMaternalInfo && (
        <section className="ss-inner-section">
          <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
            Maternal &amp; ANC Health Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Pregnant: <strong>{member.pregnant ?? 'Not recorded'}</strong></div>
            <div>LMP: <strong className="ss-date-nowrap">{member.lmp_date ? formatDay(member.lmp_date) : 'Not recorded'}</strong></div>
            <div>EDD: <strong className="ss-date-nowrap">{member.edd ? formatDay(member.edd) : 'Not recorded'}</strong></div>
            <div>ANC Visits: <strong>{member.anc_visits_count}</strong></div>
            <div>Last ANC BP: <strong>{member.last_anc_bp ?? 'Not recorded'}</strong></div>
            <div>Last Hb (g/dL): <strong>{member.last_hb_gdl ?? 'Not recorded'}</strong></div>
            <div>Td Booster Eligible: <strong>{member.td_booster_eligible ?? 'Not recorded'}</strong></div>
          </div>
          {tdEntries.length > 0 && (
            <div className="ss-chips-row" style={{ marginTop: 4 }}>
              {tdEntries.map(([dose, dt]) => (
                <StatusChip key={dose} variant="info">
                  {dose}: {dt ? formatDay(dt) : 'Pending'}
                </StatusChip>
              ))}
            </div>
          )}
        </section>
      )}

      {hasChildInfo && (
        <section className="ss-inner-section">
          <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
            Newborn, Immunisation &amp; Nutrition Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Delivery: <strong>{member.place_of_delivery ?? 'Not recorded'}</strong></div>
            <div>Birth Weight: <strong>{member.birth_weight_kg !== null ? `${member.birth_weight_kg} kg` : 'Not recorded'}</strong></div>
            <div>MUAC: <strong>{member.last_muac_cm !== null ? `${member.last_muac_cm} cm` : 'Not recorded'}</strong></div>
            <div>MUAC Date: <strong className="ss-date-nowrap">{member.last_muac_date ? formatDay(member.last_muac_date) : 'Not recorded'}</strong></div>
            <div>Pitting Oedema: <strong>{member.bilateral_pitting_oedema ?? 'Not recorded'}</strong></div>
            <div>
              HBNC Days Done:{' '}
              <strong>
                {member.hbnc_visits_done.length > 0 ? member.hbnc_visits_done.join(', ') : 'None'}
              </strong>
            </div>
          </div>
          {vaccineEntries.length > 0 && (
            <div className="ss-chips-row" style={{ marginTop: 4 }}>
              {vaccineEntries.map(([vax, dt]) => (
                <StatusChip key={vax} variant="neutral">
                  {vax}: {dt ? formatDay(dt) : 'Not recorded'}
                </StatusChip>
              ))}
            </div>
          )}
        </section>
      )}

      {hasNcdInfo && (
        <section className="ss-inner-section">
          <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
            NCD Health Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Condition: <strong>{member.ncd_condition ?? 'Not recorded'}</strong></div>
            <div>Last BP Reading: <strong>{member.last_bp_reading ?? 'Not recorded'}</strong></div>
            <div>Last BP Date: <strong className="ss-date-nowrap">{member.last_bp_check_date ? formatDay(member.last_bp_check_date) : 'Not recorded'}</strong></div>
            <div>Last RBS (mg/dL): <strong>{member.last_rbs_mg_dl ?? 'Not recorded'}</strong></div>
            <div>Last Sugar Date: <strong className="ss-date-nowrap">{member.last_sugar_check_date ? formatDay(member.last_sugar_check_date) : 'Not recorded'}</strong></div>
          </div>
        </section>
      )}

      {!hasMaternalInfo && !hasChildInfo && !hasNcdInfo && (
        <EmptyState
          title="No condition-specific health fields recorded"
          description="Only demographic profile fields are currently recorded for this member."
        />
      )}
    </div>
  );
};

export const HouseholdDetailsPage: React.FC = () => {
  const { householdId } = useParams<{ householdId: string }>();
  const { user } = useAuth();
  const { isOfflineSqlite } = useDataMode();
  const { operationalDate } = useOperationalDate();
  const { data, loading, error, refetch } = useHouseholdDetail(householdId);

  const [activeSegment, setActiveSegment] = useState<HouseholdSegment>('members');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [briefMemberId, setBriefMemberId] = useState<string | null>(null);
  const {
    data: briefMemberDetail,
    loading: briefMemberLoading,
    error: briefMemberError,
  } = useMemberDetail(briefMemberId);
  const [completingKey, setCompletingKey] = useState<string | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const {
    data: memberDetail,
    loading: memberLoading,
    error: memberError,
    refetch: refetchMember,
  } = useMemberDetail(selectedMemberId);

  const [followupNotes, setFollowupNotes] = useState<FollowupNoteOut[]>([]);
  const [householdNoteText, setHouseholdNoteText] = useState('');
  const [savingHouseholdNote, setSavingHouseholdNote] = useState(false);
  const [householdNoteFeedback, setHouseholdNoteFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [memberNoteText, setMemberNoteText] = useState('');
  const [savingMemberNote, setSavingMemberNote] = useState(false);
  const [memberNoteFeedback, setMemberNoteFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const noteInputRef = useRef<HTMLInputElement | null>(null);

  const loadFollowupNotes = useCallback(async () => {
    if (!isOfflineSqlite || !householdId) {
      setFollowupNotes([]);
      return;
    }
    try {
      const notes = await dataService.getFollowupNotes({ householdId });
      setFollowupNotes(notes);
    } catch (err) {
      setHouseholdNoteFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to load follow-up notes.',
      });
    }
  }, [isOfflineSqlite, householdId]);

  useEffect(() => {
    setMemberNoteText('');
    setMemberNoteFeedback(null);
  }, [selectedMemberId]);

  useEffect(() => {
    setCompletionError(null);
    void loadFollowupNotes();
  }, [loadFollowupNotes]);

  const handleSaveFollowupNote = async (targetMemberId?: string | null) => {
    if (!isOfflineSqlite || !user?.ashaId || !householdId) return;
    const isMember = Boolean(targetMemberId);
    const text = (isMember ? memberNoteText : householdNoteText).trim();
    if (!text) return;

    if (isMember) {
      setSavingMemberNote(true);
      setMemberNoteFeedback(null);
    } else {
      setSavingHouseholdNote(true);
      setHouseholdNoteFeedback(null);
    }

    try {
      await dataService.addFollowupNote({
        ashaId: user.ashaId,
        householdId,
        memberId: targetMemberId ?? null,
        noteText: text,
      });
      if (isMember) {
        setMemberNoteText('');
        setMemberNoteFeedback({
          kind: 'success',
          message: 'Note saved on this phone (waiting to sync).',
        });
      } else {
        setHouseholdNoteText('');
        setHouseholdNoteFeedback({
          kind: 'success',
          message: 'Note saved on this phone (waiting to sync).',
        });
      }
      await loadFollowupNotes();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save note.';
      if (isMember) setMemberNoteFeedback({ kind: 'error', message: msg });
      else setHouseholdNoteFeedback({ kind: 'error', message: msg });
    } finally {
      if (isMember) setSavingMemberNote(false);
      else setSavingHouseholdNote(false);
    }
  };

  const handleCompleteDueItem = async (item: VisitItemOut) => {
    if (!user?.ashaId) return;
    const key = `${item.member_id}-${item.due_item}`;
    setCompletionError(null);
    setCompletingKey(key);
    try {
      await dataService.completeVisit({
        memberId: item.member_id,
        dueItem: item.due_item,
        ashaId: user.ashaId,
      });
      await refetch();
    } catch (err) {
      setCompletionError(err instanceof Error ? err.message : 'Failed to update visit.');
    } finally {
      setCompletingKey(null);
    }
  };

  const segments: { key: HouseholdSegment; label: string }[] = [
    { key: 'members', label: 'Members' },
    { key: 'due', label: 'Due' },
    { key: 'timeline', label: 'Timeline' },
    { key: 'documents', label: 'Documents' },
    { key: 'location', label: 'Location' },
    { key: 'tasks', label: 'Tasks' },
  ];

  return (
    <div className="ss-page-stack">
      {loading && <Skeleton variant="card" count={3} height={96} />}

      {!loading && error && (
        <ErrorState
          title="Unable to load household details"
          message={error}
          onRetry={() => void refetch()}
        />
      )}

      {!loading && !error && data && (
        <>
          <HouseholdSummary
            household={data.household}
            referenceDate={data.reference_date}
            onQuickAddNote={() => {
              noteInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              window.setTimeout(() => noteInputRef.current?.focus(), 220);
            }}
            onQuickScan={() => setActiveSegment('documents')}
            onQuickLocation={() => setActiveSegment('location')}
          />

          <div role="tablist" aria-label="Household sections" className="ss-segmented">
            {segments.map((seg) => {
              const active = activeSegment === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSegment(seg.key)}
                  className={`ss-segmented-btn ${active ? 'ss-segmented-btn--active' : ''}`.trim()}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>

          {activeSegment === 'members' && (
            <MembersSection
              members={data.members}
              onSelectMember={(memberId) => {
                setMemberNoteText('');
                setMemberNoteFeedback(null);
                setSelectedMemberId(memberId);
              }}
              onOpenBrief={(memberId) => setBriefMemberId(memberId)}
            />
          )}

          {activeSegment === 'due' && (
            <DueSection
              dueItems={data.due_items}
              ashaId={user?.ashaId}
              isOfflineSqlite={isOfflineSqlite}
              completingKey={completingKey}
              completionError={completionError}
              onCompleteItem={handleCompleteDueItem}
            />
          )}

          {activeSegment === 'timeline' && (
            <TimelineSection dueItems={data.due_items} followupNotes={followupNotes} />
          )}

          {activeSegment === 'documents' && <DocumentsSection />}

          {activeSegment === 'location' && (
            <LocationSection village={data.household.village} houseNo={data.household.house_no} />
          )}

          {activeSegment === 'tasks' && <TasksSection />}

          <NotesSection
            isOfflineSqlite={isOfflineSqlite}
            notes={followupNotes}
            noteText={householdNoteText}
            saving={savingHouseholdNote}
            feedback={householdNoteFeedback}
            noteInputRef={noteInputRef}
            onChangeText={setHouseholdNoteText}
            onSave={() => void handleSaveFollowupNote(null)}
          />
        </>
      )}

      {/* Member Health Info Sheet */}
      <BottomSheet
        open={Boolean(selectedMemberId)}
        onClose={() => {
          setSelectedMemberId(null);
          setMemberNoteText('');
          setMemberNoteFeedback(null);
        }}
        title={memberDetail ? memberDetail.member.name : 'Health record'}
        subtitle={
          memberDetail
            ? `House ${memberDetail.member.house_no} · ${memberDetail.member.village}`
            : undefined
        }
      >
        {memberLoading && <Skeleton variant="row" count={3} height={64} />}
        {!memberLoading && memberError && (
          <ErrorState
            title="Could not load member record"
            message={memberError}
            onRetry={() => void refetchMember()}
          />
        )}
        {!memberLoading && !memberError && memberDetail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <MemberProfileBody member={memberDetail.member} />
            {isOfflineSqlite && (
              <div className="ss-inner-section">
                <strong style={{ fontSize: 14, color: 'var(--text-heading)' }}>
                  Member note
                </strong>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <Input
                      placeholder="Add note for this member..."
                      aria-label="Member follow-up note"
                      value={memberNoteText}
                      onChange={(e) => setMemberNoteText(e.target.value)}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={savingMemberNote}
                    disabled={!memberNoteText.trim() || savingMemberNote}
                    onClick={() => void handleSaveFollowupNote(memberDetail.member.member_id)}
                  >
                    Save note
                  </Button>
                </div>
                <VoiceNoteControl
                  currentValue={memberNoteText}
                  onInsertTranscript={setMemberNoteText}
                  disabled={savingMemberNote}
                />
                {memberNoteFeedback && (
                  <Banner variant={memberNoteFeedback.kind === 'error' ? 'danger' : 'info'}>
                    {memberNoteFeedback.message}
                  </Banner>
                )}
                {followupNotes
                  .filter((n) => n.member_id === memberDetail.member.member_id)
                  .slice(0, 4)
                  .map((n) => (
                    <div
                      key={n.note_id}
                      style={{
                        fontSize: 13,
                        color: 'var(--text-secondary)',
                        paddingTop: 6,
                        borderTop: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>{n.note_text}</div>
                      <div className="ss-date-nowrap" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        {formatDay(n.created_at)} · {formatTime(n.created_at)}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      <PreVisitBriefSheet
        open={Boolean(briefMemberId)}
        onClose={() => setBriefMemberId(null)}
        member={
          briefMemberDetail?.member ??
          (() => {
            const summary = data?.members.find((m) => m.member_id === briefMemberId);
            if (!summary || !data) return null;
            return {
              member_id: summary.member_id,
              name: summary.name,
              relation: summary.relation,
              sex: summary.sex,
              dob: summary.dob,
              pregnant: summary.pregnant,
              ncd_condition: summary.ncd_condition,
              household_id: data.household.household_id,
              house_no: data.household.house_no,
              village: data.household.village,
              asha_id: data.household.asha_id,
            };
          })()
        }
        visitItems={
          briefMemberDetail?.due_items ??
          (data?.due_items ?? []).filter((d) => d.member_id === briefMemberId)
        }
        today={data?.reference_date || operationalDate}
        loadingMember={briefMemberLoading}
        memberLoadError={briefMemberError}
      />
    </div>
  );
};
