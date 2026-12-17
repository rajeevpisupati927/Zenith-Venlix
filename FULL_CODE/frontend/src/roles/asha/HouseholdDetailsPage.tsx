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
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useCareTimeline, useFollowupTasks } from '../../hooks/useFollowups';
import { useHouseholdDetail, useMemberDetail } from '../../hooks/useHouseholds';
import { useOperationalDate } from '../../hooks/useOperationalDate';
import { dataService } from '../../services/data/dataService';
import {
  FollowupNoteOut,
  HouseholdLocationAuditOut,
  HouseholdLocationOut,
  MemberProfileOut,
  ScannedDocumentOut,
  VerifiedObservationOut,
} from '../../types/domain';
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
  VoiceNoteControl,
} from '../../components/common';
import { DataQualityFlagsPanel } from '../../components/dashboard/DataQualityFlagsPanel';
import { CareTimelineCard } from '../../components/household/CareTimelineCard';
import {
  DocumentScanModal,
  ScannedDocumentsCard,
} from '../../components/household/DocumentScanModal';
import { FollowupTasksCard } from '../../components/household/FollowupTasksCard';
import { HouseholdLocationCard } from '../../components/household/HouseholdLocationCard';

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
      <DataQualityFlagsPanel flags={member.data_quality_flags} />
      {/* Demographics */}
      <div
        className="ss-neu-inset"
        style={{
          padding: 12,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Member ID</div>
          <strong style={{ fontFamily: 'var(--font-mono)' }}>{member.member_id}</strong>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Relation / Sex</div>
          <strong>
            {member.relation} · {member.sex}
          </strong>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>DOB</div>
          <strong>{member.dob || 'Not recorded'}</strong>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Age (days)</div>
          <strong>{member.age_days !== null ? member.age_days : 'Not recorded'}</strong>
        </div>
      </div>

      {/* Maternal / ANC Context */}
      {hasMaternalInfo && (
        <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text-heading)' }}>
            Maternal & ANC Health Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Pregnant: <strong>{member.pregnant ?? 'Not recorded'}</strong></div>
            <div>LMP: <strong>{member.lmp_date ?? 'Not recorded'}</strong></div>
            <div>EDD: <strong>{member.edd ?? 'Not recorded'}</strong></div>
            <div>ANC Visits: <strong>{member.anc_visits_count}</strong></div>
            <div>Last ANC BP: <strong>{member.last_anc_bp ?? 'Not recorded'}</strong></div>
            <div>Last Hb (g/dL): <strong>{member.last_hb_gdl ?? 'Not recorded'}</strong></div>
            <div>Td Booster Eligible: <strong>{member.td_booster_eligible ?? 'Not recorded'}</strong></div>
          </div>
          {tdEntries.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {tdEntries.map(([dose, dt]) => (
                <span key={dose} className="ss-badge ss-badge-soft">
                  {dose}: {dt || 'Pending'}
                </span>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Child / Newborn / Nutrition Context */}
      {hasChildInfo && (
        <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text-heading)' }}>
            Newborn, Immunisation & Nutrition Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Delivery: <strong>{member.place_of_delivery ?? 'Not recorded'}</strong></div>
            <div>Birth Weight: <strong>{member.birth_weight_kg !== null ? `${member.birth_weight_kg} kg` : 'Not recorded'}</strong></div>
            <div>MUAC: <strong>{member.last_muac_cm !== null ? `${member.last_muac_cm} cm` : 'Not recorded'}</strong></div>
            <div>MUAC Date: <strong>{member.last_muac_date ?? 'Not recorded'}</strong></div>
            <div>Pitting Oedema: <strong>{member.bilateral_pitting_oedema ?? 'Not recorded'}</strong></div>
            <div>
              HBNC Days Done:{' '}
              <strong>
                {member.hbnc_visits_done.length > 0 ? member.hbnc_visits_done.join(', ') : 'None'}
              </strong>
            </div>
          </div>
          {vaccineEntries.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {vaccineEntries.map(([vax, dt]) => (
                <span key={vax} className="ss-badge ss-badge-neutral">
                  {vax}: {dt || 'Not recorded'}
                </span>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* NCD Context */}
      {hasNcdInfo && (
        <Card padding={14} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 13.5, color: 'var(--text-heading)' }}>
            NCD Health Information
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <div>Condition: <strong>{member.ncd_condition ?? 'Not recorded'}</strong></div>
            <div>Last BP Reading: <strong>{member.last_bp_reading ?? 'Not recorded'}</strong></div>
            <div>Last BP Date: <strong>{member.last_bp_check_date ?? 'Not recorded'}</strong></div>
            <div>Last RBS (mg/dL): <strong>{member.last_rbs_mg_dl ?? 'Not recorded'}</strong></div>
            <div>Last Sugar Date: <strong>{member.last_sugar_check_date ?? 'Not recorded'}</strong></div>
          </div>
        </Card>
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
  const { operationalDate } = useOperationalDate();
  const { data, loading, error, refetch } = useHouseholdDetail(householdId);
  const {
    tasks: followupTasks,
    reminders: taskReminders,
    missedReminders,
    loading: tasksLoading,
    error: tasksError,
    createTask,
    rescheduleTask,
    completeTask,
  } = useFollowupTasks({ ashaId: user?.ashaId, householdId });
  const {
    events: householdTimeline,
    loading: hhTimelineLoading,
    error: hhTimelineError,
  } = useCareTimeline({ householdId });
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});
  const [expandedDueItems, setExpandedDueItems] = useState<Record<string, boolean>>({});
  const {
    events: memberTimeline,
    loading: memTimelineLoading,
    error: memTimelineError,
  } = useCareTimeline({ householdId, memberId: selectedMemberId });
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
  const [scannedDocs, setScannedDocs] = useState<ScannedDocumentOut[]>([]);
  const [verifiedObs, setVerifiedObs] = useState<VerifiedObservationOut[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ScannedDocumentOut | null>(null);
  const [schedulingObsId, setSchedulingObsId] = useState<string | null>(null);
  const [ocrFollowupFeedback, setOcrFollowupFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [hhLocation, setHhLocation] = useState<HouseholdLocationOut | null>(null);
  const [hhLocationAudit, setHhLocationAudit] = useState<HouseholdLocationAuditOut[]>([]);

  const loadFollowupNotes = useCallback(async () => {
    if (!isOfflineSqlite || !householdId) {
      setFollowupNotes([]);
      setScannedDocs([]);
      setVerifiedObs([]);
      setHhLocation(null);
      setHhLocationAudit([]);
      return;
    }
    try {
      const [notes, docs, obs, loc, locAudit] = await Promise.all([
        dataService.getFollowupNotes({ householdId }),
        dataService.getScannedDocuments({ householdId }),
        dataService.getVerifiedObservations({ householdId }),
        dataService.getHouseholdLocation(householdId),
        dataService.getHouseholdLocationAudit(householdId),
      ]);
      setFollowupNotes(notes);
      setScannedDocs(docs);
      setVerifiedObs(obs);
      setHhLocation(loc);
      setHhLocationAudit(locAudit);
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

  const handleScheduleFollowupFromObservation = async (obs: VerifiedObservationOut) => {
    if (!isOfflineSqlite || !user?.ashaId || !householdId) return;
    setSchedulingObsId(obs.observation_id);
    setOcrFollowupFeedback(null);
    try {
      const [y, m, d] = operationalDate.split('-').map(Number);
      const dueObj = new Date(y, (m || 1) - 1, (d || 1) + 3);
      const dueDate = `${dueObj.getFullYear()}-${String(dueObj.getMonth() + 1).padStart(2, '0')}-${String(dueObj.getDate()).padStart(2, '0')}`;
      await createTask({
        householdId,
        memberId: obs.member_id ?? null,
        sourceRecordId: obs.observation_id,
        title: `Follow-up ${obs.field_label}: ${obs.verified_value}${obs.unit ? ` ${obs.unit}` : ''}`,
        dueDate,
        reason: `Created from human-verified OCR observation ${obs.observation_id} (Document ${obs.document_id}).`,
        enableReminder: true,
      });
      setOcrFollowupFeedback({
        kind: 'success',
        message: `Follow-up task scheduled for verified observation '${obs.field_label}' (due ${dueDate}).`,
      });
    } catch (err) {
      setOcrFollowupFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to schedule follow-up from OCR observation.',
      });
    } finally {
      setSchedulingObsId(null);
    }
  };

  return (
    <div className="ss-page-stack">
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
          <Card padding={20} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 13,
                    background: 'var(--accent-gradient)',
                    color: 'var(--text-on-brand)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Home size={20} />
                </span>
                <div>
                  <h2 style={{ fontSize: 20 }}>
                    House {data.household.house_no} · {data.household.head_name}
                  </h2>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{data.household.household_id}</span>
                    {' · '}Reference Date {data.reference_date}
                  </div>
                </div>
              </div>

              {data.household.highest_priority ? (
                <PriorityBadge priority={data.household.highest_priority} />
              ) : (
                <span className="ss-badge ss-badge-neutral">No Active Due Items</span>
              )}
            </div>

            <div
              className="ss-neu-inset"
              style={{
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 18,
                flexWrap: 'wrap',
                fontSize: 13.5,
                color: 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapPin size={15} />
                <strong>Village:</strong> {data.household.village}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Users size={15} />
                <strong>Members:</strong> {data.household.members_count}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <User size={15} />
                <strong>ASHA:</strong> {data.household.asha_name} ({data.household.asha_id})
              </span>
            </div>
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
              <div className="ss-grid ss-grid-2">
                {data.members.map((m) => {
                  const isExpanded = Boolean(expandedMembers[m.member_id]);
                  return (
                    <div
                      key={m.member_id}
                      className="ss-neu-inset"
                      style={{
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      {/* Level 1: Member Summary */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ fontSize: 15, overflowWrap: 'anywhere' }}>
                            {m.name}
                          </strong>
                          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                            {m.relation} · {m.sex}
                            {m.due_items_count > 0 ? ` · ${m.due_items_count} due` : ''}
                          </div>
                        </div>
                        {m.highest_priority ? (
                          <PriorityBadge priority={m.highest_priority} />
                        ) : (
                          <span className="ss-badge ss-badge-success">No Due Items</span>
                        )}
                      </div>

                      {/* Level 2: Expandable Member Metadata */}
                      <div
                        className="ss-disclosure-panel"
                        data-open={isExpanded ? 'true' : 'false'}
                        aria-hidden={!isExpanded}
                      >
                        <div className="ss-disclosure-inner">
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                              paddingTop: 6,
                              borderTop: '1px solid var(--border-subtle)',
                            }}
                          >
                            <div className="ss-kv-grid">
                              <div>
                                <div className="ss-kv-label">Member ID</div>
                                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                                  {m.member_id}
                                </div>
                              </div>
                              <div>
                                <div className="ss-kv-label">Date of Birth</div>
                                <div className="ss-kv-value">{m.dob || 'Not recorded'}</div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {m.pregnant === 'Y' && (
                                <span className="ss-badge ss-badge-info">Pregnant</span>
                              )}
                              {m.ncd_condition && (
                                <span className="ss-badge ss-badge-warning">
                                  NCD: {m.ncd_condition}
                                </span>
                              )}
                            </div>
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
                            isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          }
                        >
                          {isExpanded ? 'Hide Details' : 'View Details'}
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setMemberNoteText('');
                            setMemberNoteFeedback(null);
                            setSelectedMemberId(m.member_id);
                          }}
                          leftIcon={<Stethoscope size={14} />}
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
              <h3 style={{ fontSize: 17 }}>Applicable Visits & Due Items</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                Items currently due for this household as of {data.reference_date}.
              </p>
            </div>

            {completionError && (
              <ErrorState title="Visit completion error" message={completionError} />
            )}

            {data.due_items.length === 0 ? (
              <EmptyState
                title="No due visits in this household"
                description="No overdue, today, or this-week visits are scheduled for members of this household."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.due_items.map((item) => {
                  const key = `${item.member_id}-${item.due_item}`;
                  const isItemExpanded = Boolean(expandedDueItems[key]);
                  return (
                    <div
                      key={key}
                      className="ss-neu-inset"
                      style={{
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: 14, overflowWrap: 'anywhere' }}>
                            {item.member_name} — {item.due_item}
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: 'var(--text-secondary)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              marginTop: 3,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={13} />
                              {item.due_date || 'Date not recorded'}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <PriorityBadge priority={item.priority} highRisk={item.is_high_risk} />
                          {item.completed_at ? (
                            <span className="ss-badge ss-badge-success">
                              <CheckCircle2 size={12} /> Completed
                            </span>
                          ) : (
                            <StatusBadge status={item.status} />
                          )}
                        </div>
                      </div>

                      <div
                        className="ss-disclosure-panel"
                        data-open={isItemExpanded ? 'true' : 'false'}
                        aria-hidden={!isItemExpanded}
                      >
                        <div className="ss-disclosure-inner">
                          <div
                            style={{
                              paddingTop: 8,
                              borderTop: '1px solid var(--border-subtle)',
                            }}
                          >
                            <div className="ss-kv-grid">
                              <div>
                                <div className="ss-kv-label">Member ID</div>
                                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                                  {item.member_id}
                                </div>
                              </div>
                              <div>
                                <div className="ss-kv-label">Protocol Section</div>
                                <div className="ss-kv-value">{item.source_section}</div>
                              </div>
                              <div>
                                <div className="ss-kv-label">Rule ID</div>
                                <div className="ss-kv-value" style={{ fontFamily: 'var(--font-mono)' }}>
                                  {item.rule_id}
                                </div>
                              </div>
                              {item.completed_at && (
                                <div>
                                  <div className="ss-kv-label">Completed At</div>
                                  <div className="ss-kv-value">
                                    {new Date(item.completed_at).toLocaleString()}
                                  </div>
                                </div>
                              )}
                            </div>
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
                            isItemExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          }
                        >
                          {isItemExpanded ? 'Hide Details' : 'View Details'}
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
                                    err instanceof Error ? err.message : 'Failed to complete visit.',
                                  );
                                } finally {
                                  setCompletingKey(null);
                                }
                              }}
                              leftIcon={<CheckCircle2 size={14} />}
                            >
                              Complete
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
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                            {n.member_name ? `${n.member_name} · ` : 'Household · '}
                            {new Date(n.created_at).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ExpandableSection>
            )}
          </Card>

          {/* Section 4: Follow-up Tasks & Local Reminders (V2 Phase 2) */}
          {isOfflineSqlite && (
            <FollowupTasksCard
              householdId={data.household.household_id}
              members={data.members}
              defaultDueDate={operationalDate}
              tasks={followupTasks}
              reminders={taskReminders}
              missedReminders={missedReminders}
              loading={tasksLoading}
              error={tasksError}
              canCreate={user?.ashaId === data.household.asha_id}
              onCreateTask={createTask}
              onRescheduleTask={rescheduleTask}
              onCompleteTask={completeTask}
            />
          )}

          {/* Section 5: Scanned Documents & Human-Verified OCR Observations (V2 Phase 3) */}
          {isOfflineSqlite && user?.ashaId && (
            <>
              {ocrFollowupFeedback && (
                <div
                  className={
                    ocrFollowupFeedback.kind === 'error'
                      ? 'ss-voice-banner ss-voice-banner-err'
                      : 'ss-voice-banner ss-voice-banner-ok'
                  }
                  role="status"
                >
                  {ocrFollowupFeedback.message}
                </div>
              )}
              <ScannedDocumentsCard
                householdId={data.household.household_id}
                ashaId={user.ashaId}
                documents={scannedDocs}
                observations={verifiedObs}
                onOpenScanner={(doc) => {
                  setEditingDoc(doc ?? null);
                  setScannerOpen(true);
                }}
                onChanged={() => void loadFollowupNotes()}
                onScheduleFollowupFromObservation={
                  user.ashaId === data.household.asha_id
                    ? handleScheduleFollowupFromObservation
                    : undefined
                }
                scheduledSourceIds={
                  new Set(
                    followupTasks
                      .filter((t) => t.status !== 'COMPLETED' && t.source_record_id)
                      .map((t) => t.source_record_id as string),
                  )
                }
                schedulingObservationId={schedulingObsId}
              />
            </>
          )}

          {/* Section 5b: Household GPS Location & Verification (V2 Phase 4) */}
          {isOfflineSqlite && user?.ashaId && hhLocation && (
            <HouseholdLocationCard
              householdId={data.household.household_id}
              ashaId={user.ashaId}
              canEdit={user.ashaId === data.household.asha_id}
              location={hhLocation}
              audit={hhLocationAudit}
              onUpdated={() => void loadFollowupNotes()}
            />
          )}

          {/* Section 6: Unified Chronological Household Timeline (V2 Phase 2) */}
          {isOfflineSqlite && (
            <CareTimelineCard
              title="Household Care Timeline"
              subtitle={`Historical register milestones and persisted field events for Household ${data.household.household_id}.`}
              events={householdTimeline}
              loading={hhTimelineLoading}
              error={hhTimelineError}
            />
          )}
        </>
      )}

      {isOfflineSqlite && user?.ashaId && data && (
        <DocumentScanModal
          open={scannerOpen}
          householdId={data.household.household_id}
          members={data.members}
          ashaId={user.ashaId}
          initialDocument={editingDoc}
          onClose={() => setScannerOpen(false)}
          onSaved={() => void loadFollowupNotes()}
        />
      )}

      {/* Member Health Info Modal */}
      <Modal
        open={Boolean(selectedMemberId)}
        onClose={() => setSelectedMemberId(null)}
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
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
              </div>
            )}
            {isOfflineSqlite && (
              <CareTimelineCard
                title={`Member Timeline (${memberDetail.member.name})`}
                subtitle="Chronological member immunisation, ANC milestones, tasks, and completions."
                events={memberTimeline}
                loading={memTimelineLoading}
                error={memTimelineError}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
