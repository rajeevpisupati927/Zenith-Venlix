import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Home,
  MapPin,
  MessageSquarePlus,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useHouseholdDetail, useMemberDetail } from '../../hooks/useHouseholds';
import { dataService } from '../../services/data/dataService';
import { FollowupNoteOut, MemberProfileOut } from '../../types/domain';
import { t } from '../../i18n/strings';
import { formatDay, formatTime } from '../../utils/formatDate';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ExpandableSection,
  Input,
  LoadingSkeleton,
  Modal,
  PriorityBadge,
  StatusBadge,
  StatusChip,
  TechnicalDetails,
  VoiceNoteControl,
} from '../../components/common';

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
      {/* Demographics */}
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

      {/* Maternal / ANC Context */}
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

      {/* Child / Newborn / Nutrition Context */}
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

      {/* NCD Context */}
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
  const navigate = useNavigate();
  const { householdId } = useParams<{ householdId: string }>();
  const { user } = useAuth();
  const { isOfflineSqlite } = useDataMode();
  const { data, loading, error, refetch } = useHouseholdDetail(householdId);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});
  const [expandedDueItems, setExpandedDueItems] = useState<Record<string, boolean>>({});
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
        message: err instanceof Error ? err.message : 'Unable to load saved follow-up notes from SQLite.',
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
          message: 'Follow-up note saved locally (queued for sync).',
        });
      } else {
        setHouseholdNoteText('');
        setHouseholdNoteFeedback({
          kind: 'success',
          message: 'Household follow-up note saved locally (queued for sync).',
        });
      }
      await loadFollowupNotes();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save follow-up note.';
      if (isMember) {
        setMemberNoteFeedback({ kind: 'error', message: msg });
      } else {
        setHouseholdNoteFeedback({ kind: 'error', message: msg });
      }
    } finally {
      if (isMember) setSavingMemberNote(false);
      else setSavingHouseholdNote(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/asha/households')}
          leftIcon={<ArrowLeft size={15} />}
        >
          Back to Households
        </Button>
      </div>

      {loading && <LoadingSkeleton rows={4} height={110} />}

      {!loading && error && (
        <ErrorState
          title="Unable to load household details"
          message={error}
          onRetry={() => void refetch()}
        />
      )}

      {!loading && !error && data && (
        <>
          {/* Section 1: Household Information */}
          <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--accent-gradient)',
                    color: 'var(--text-on-brand)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Home size={20} strokeWidth={1.75} />
                </span>
                <div className="ss-card-title-row">
                  <h2 style={{ fontSize: 20, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                    House {data.household.house_no} · {data.household.head_name}
                  </h2>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      marginTop: 3,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <MapPin size={14} strokeWidth={1.75} />
                      {data.household.village}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Users size={14} strokeWidth={1.75} />
                      {data.household.members_count} members
                    </span>
                  </div>
                </div>
              </div>

              {data.household.highest_priority && (
                <div className="ss-chips-row">
                  <PriorityBadge priority={data.household.highest_priority} />
                </div>
              )}
            </div>

            <TechnicalDetails>
              <div>Household ID: <code>{data.household.household_id}</code></div>
              <div>Reference date: <code>{data.reference_date}</code></div>
              <div>Assigned ASHA: {data.household.asha_name} (<code>{data.household.asha_id}</code>)</div>
            </TechnicalDetails>
          </Card>

          {/* Section 2: Household Members & Health Context Access */}
          <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h3 style={{ fontSize: 17 }}>Household Members</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                Select a member to view recorded maternal, child, immunisation, or NCD health fields.
              </p>
            </div>

            {data.members.length === 0 ? (
              <EmptyState
                title="No members listed"
                description="No member records were returned for this household."
              />
            ) : (
              <div className="ss-divider-list">
                {data.members.map((m) => {
                  const isExpanded = Boolean(expandedMembers[m.member_id]);
                  return (
                    <div key={m.member_id} className="ss-divider-row">
                      {/* Level 1: Member Summary */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                        <div className="ss-card-title-row">
                          <strong style={{ fontSize: 15, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                            {m.name}
                          </strong>
                          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                            {m.relation} · {m.sex}
                            {m.due_items_count > 0 ? ` · ${m.due_items_count} due` : ''}
                          </div>
                        </div>
                        {m.highest_priority && (
                          <div className="ss-chips-row">
                            <PriorityBadge priority={m.highest_priority} />
                          </div>
                        )}
                      </div>

                      {/* Level 2: Expandable Member Metadata */}
                      <div
                        className="ss-disclosure-panel"
                        data-open={isExpanded ? 'true' : 'false'}
                        aria-hidden={!isExpanded}
                      >
                        <div className="ss-disclosure-inner">
                          <div className="ss-inner-section">
                            <div className="ss-kv-grid">
                              <div>
                                <div className="ss-kv-label">Date of birth</div>
                                <div className="ss-kv-value">
                                  <span className="ss-date-nowrap">
                                    {m.dob ? formatDay(m.dob) : t('status.noDate')}
                                  </span>
                                </div>
                              </div>
                            </div>
                            {(m.pregnant === 'Y' || m.ncd_condition) && (
                              <div className="ss-chips-row">
                                {m.pregnant === 'Y' && <StatusChip variant="info">Pregnant</StatusChip>}
                                {m.ncd_condition && <StatusChip variant="warn">{m.ncd_condition}</StatusChip>}
                              </div>
                            )}
                            <TechnicalDetails>
                              <div>Member ID: <code>{m.member_id}</code></div>
                              {m.dob && <div>Raw DOB: <code>{m.dob}</code></div>}
                            </TechnicalDetails>
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedMembers((prev) => ({
                              ...prev,
                              [m.member_id]: !prev[m.member_id],
                            }))
                          }
                          rightIcon={
                            isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />
                          }
                        >
                          {isExpanded ? t('common.hideDetails') : t('common.viewDetails')}
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setMemberNoteText('');
                            setMemberNoteFeedback(null);
                            setSelectedMemberId(m.member_id);
                          }}
                          leftIcon={<Stethoscope size={15} />}
                        >
                          Health Record
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Section 3: Household Visit History / Applicable Due Items */}
          <Card padding={18} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h3 style={{ fontSize: 17 }}>Scheduled Visits</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                Visits due for members in this household.
              </p>
            </div>

            {completionError && (
              <ErrorState title="Visit update error" message={completionError} />
            )}

            {data.due_items.length === 0 ? (
              <EmptyState
                title="No due visits in this household"
                description="No overdue, due now, or upcoming visits are scheduled for this household."
              />
            ) : (
              <div className="ss-divider-list">
                {data.due_items.map((item) => {
                  const key = `${item.member_id}-${item.due_item}`;
                  const isItemExpanded = Boolean(expandedDueItems[key]);
                  const edgeClass = item.completed_at
                    ? 'ss-divider-row--edge-success'
                    : item.priority === 1
                      ? 'ss-divider-row--edge-danger'
                      : item.priority === 2
                        ? 'ss-divider-row--edge-warn'
                        : '';
                  return (
                    <div
                      key={key}
                      className={`ss-divider-row ${edgeClass}`.trim()}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                        <div className="ss-card-title-row">
                          <div style={{ fontWeight: 700, fontSize: 14.5, overflowWrap: 'break-word', wordBreak: 'normal' }}>
                            {item.member_name} — {item.due_item}
                          </div>
                          <div
                            style={{
                              fontSize: 13,
                              color: 'var(--text-secondary)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 2,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span className="ss-date-nowrap" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={14} strokeWidth={1.75} />
                              {item.due_date ? formatDay(item.due_date) : t('status.noDate')}
                            </span>
                          </div>
                        </div>

                        <div className="ss-chips-row">
                          {item.completed_at ? (
                            <StatusChip variant="success">{t('status.done')}</StatusChip>
                          ) : (
                            <StatusBadge status={item.status} dueDate={item.due_date} />
                          )}
                        </div>
                      </div>

                      <div
                        className="ss-disclosure-panel"
                        data-open={isItemExpanded ? 'true' : 'false'}
                        aria-hidden={!isItemExpanded}
                      >
                        <div className="ss-disclosure-inner">
                          <div className="ss-inner-section">
                            {item.completed_at && (
                              <div style={{ fontSize: 13 }}>
                                <strong>{t('status.done')}:</strong>{' '}
                                <span className="ss-date-nowrap">
                                  {formatDay(item.completed_at)} · {formatTime(item.completed_at)}
                                </span>
                              </div>
                            )}
                            <TechnicalDetails>
                              <div>Member ID: <code>{item.member_id}</code></div>
                              <div>Protocol section: <code>{item.source_section}</code></div>
                              <div>Rule ID: <code>{item.rule_id}</code></div>
                              {item.due_date && <div>Raw due date: <code>{item.due_date}</code></div>}
                              {item.completed_at && <div>Completed timestamp: <code>{item.completed_at}</code></div>}
                            </TechnicalDetails>
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-expanded={isItemExpanded}
                          onClick={() =>
                            setExpandedDueItems((prev) => ({
                              ...prev,
                              [key]: !prev[key],
                            }))
                          }
                          rightIcon={
                            isItemExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />
                          }
                        >
                          {isItemExpanded ? t('common.hideDetails') : t('common.viewDetails')}
                        </Button>

                        {!item.completed_at &&
                          isOfflineSqlite &&
                          user?.ashaId === item.asha_id && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={completingKey === key}
                              onClick={async () => {
                                setCompletionError(null);
                                setCompletingKey(key);
                                try {
                                  await dataService.completeVisit({
                                    memberId: item.member_id,
                                    dueItem: item.due_item,
                                    ashaId: user.ashaId!,
                                  });
                                  await refetch();
                                } catch (err) {
                                  setCompletionError(
                                    err instanceof Error ? err.message : 'Failed to update visit.',
                                  );
                                } finally {
                                  setCompletingKey(null);
                                }
                              }}
                              leftIcon={<CheckCircle2 size={15} />}
                            >
                              {t('visits.markVisitDone')}
                            </Button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isOfflineSqlite && (
              <ExpandableSection
                title="Household Follow-up Notes (Offline)"
                subtitle="Record typed or Telugu voice follow-up notes"
                icon={<MessageSquarePlus size={16} />}
                badge={
                  followupNotes.length > 0 ? (
                    <span className="ss-badge ss-badge-info">{followupNotes.length}</span>
                  ) : undefined
                }
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <Input
                        placeholder="Type or dictate Telugu follow-up note..."
                        aria-label="Household follow-up note"
                        value={householdNoteText}
                        onChange={(e) => setHouseholdNoteText(e.target.value)}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={savingHouseholdNote}
                      disabled={!householdNoteText.trim() || savingHouseholdNote}
                      onClick={() => void handleSaveFollowupNote(null)}
                    >
                      Save Note
                    </Button>
                  </div>
                  <VoiceNoteControl
                    currentValue={householdNoteText}
                    onInsertTranscript={setHouseholdNoteText}
                    disabled={savingHouseholdNote}
                  />
                  {householdNoteFeedback && (
                    <div
                      role={householdNoteFeedback.kind === 'error' ? 'alert' : 'status'}
                      className={householdNoteFeedback.kind === 'error' ? 'ss-neu-inset' : undefined}
                      style={{
                        fontSize: 12.5,
                        padding: householdNoteFeedback.kind === 'error' ? '8px 10px' : 0,
                        borderColor:
                          householdNoteFeedback.kind === 'error'
                            ? 'var(--status-error-border)'
                            : undefined,
                        background:
                          householdNoteFeedback.kind === 'error'
                            ? 'var(--status-error-bg)'
                            : undefined,
                        color:
                          householdNoteFeedback.kind === 'error'
                            ? 'var(--status-error-text)'
                            : 'var(--status-success-text)',
                      }}
                    >
                      {householdNoteFeedback.message}
                    </div>
                  )}
                  {followupNotes.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {followupNotes.slice(0, 5).map((n) => (
                        <div
                          key={n.note_id}
                          style={{
                            fontSize: 12.5,
                            color: 'var(--text-secondary)',
                            paddingTop: 6,
                            borderTop: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div>{n.note_text}</div>
                          <div className="ss-date-nowrap" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {n.member_name ? `${n.member_name} · ` : 'Household · '}
                            {formatDay(n.created_at)} · {formatTime(n.created_at)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ExpandableSection>
            )}
          </Card>
        </>
      )}

      {/* Member Health Info Modal */}
      <Modal
        open={Boolean(selectedMemberId)}
        onClose={() => {
          setSelectedMemberId(null);
          setMemberNoteText('');
          setMemberNoteFeedback(null);
        }}
        title={memberDetail ? memberDetail.member.name : 'Member Health Information'}
        subtitle={
          memberDetail
            ? `Household ${memberDetail.member.house_no} · ${memberDetail.member.village}`
            : undefined
        }
        footer={<Button onClick={() => setSelectedMemberId(null)}>Close</Button>}
      >
        {memberLoading && <LoadingSkeleton rows={3} height={70} />}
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
              <div
                className="ss-neu-inset"
                style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <strong style={{ fontSize: 13.5, color: 'var(--text-heading)' }}>
                  Member Follow-up Note
                </strong>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <Input
                      placeholder="Add follow-up note for this member..."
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
                    Save Note
                  </Button>
                </div>
                <VoiceNoteControl
                  currentValue={memberNoteText}
                  onInsertTranscript={setMemberNoteText}
                  disabled={savingMemberNote}
                />
                {memberNoteFeedback && (
                  <div
                    role={memberNoteFeedback.kind === 'error' ? 'alert' : 'status'}
                    className={memberNoteFeedback.kind === 'error' ? 'ss-neu-inset' : undefined}
                    style={{
                      fontSize: 12.5,
                      padding: memberNoteFeedback.kind === 'error' ? '8px 10px' : 0,
                      borderColor:
                        memberNoteFeedback.kind === 'error'
                          ? 'var(--status-error-border)'
                          : undefined,
                      background:
                        memberNoteFeedback.kind === 'error'
                          ? 'var(--status-error-bg)'
                          : undefined,
                      color:
                        memberNoteFeedback.kind === 'error'
                          ? 'var(--status-error-text)'
                          : 'var(--status-success-text)',
                    }}
                  >
                    {memberNoteFeedback.message}
                  </div>
                )}
                {followupNotes
                  .filter((n) => n.member_id === memberDetail.member.member_id)
                  .slice(0, 4)
                  .map((n) => (
                    <div
                      key={n.note_id}
                      style={{
                        fontSize: 12.5,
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
      </Modal>
    </div>
  );
};
