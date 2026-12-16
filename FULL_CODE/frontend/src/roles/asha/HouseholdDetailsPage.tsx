import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Home, MapPin, Stethoscope, User, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useDataMode } from '../../hooks/useDataMode';
import { useHouseholdDetail, useMemberDetail } from '../../hooks/useHouseholds';
import { dataService } from '../../services/data/dataService';
import { MemberProfileOut } from '../../types/domain';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
  PriorityBadge,
  StatusBadge,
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
  const { data, loading, error, refetch } = useHouseholdDetail(householdId);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [completingKey, setCompletingKey] = useState<string | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const {
    data: memberDetail,
    loading: memberLoading,
    error: memberError,
    refetch: refetchMember,
  } = useMemberDetail(selectedMemberId);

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
                {data.members.map((m) => (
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
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 15 }}>{m.name}</strong>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {m.relation} · {m.sex} · {m.dob ? `DOB ${m.dob}` : 'DOB N/A'}
                        </div>
                      </div>
                      {m.highest_priority ? (
                        <PriorityBadge priority={m.highest_priority} />
                      ) : (
                        <span className="ss-badge ss-badge-neutral">No Due Items</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="ss-badge ss-badge-neutral" style={{ fontFamily: 'var(--font-mono)' }}>
                        {m.member_id}
                      </span>
                      {m.pregnant === 'Y' && <span className="ss-badge ss-badge-soft">Pregnant</span>}
                      {m.ncd_condition && (
                        <span className="ss-badge ss-badge-soft">NCD: {m.ncd_condition}</span>
                      )}
                      {m.due_items_count > 0 && (
                        <span className="ss-badge ss-badge-p2">
                          {m.due_items_count} due item{m.due_items_count === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>

                    <div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedMemberId(m.member_id)}
                        leftIcon={<Stethoscope size={14} />}
                      >
                        Available Health Info
                      </Button>
                    </div>
                  </div>
                ))}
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
                  return (
                    <div
                      key={key}
                      className="ss-neu-inset"
                      style={{
                        padding: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>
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
                          <span>· {item.source_section}</span>
                          {item.completed_at && (
                            <span>· Completed {new Date(item.completed_at).toLocaleString()}</span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <PriorityBadge priority={item.priority} highRisk={item.is_high_risk} />
                        <StatusBadge status={item.status} />
                        {item.completed_at ? (
                          <span className="ss-badge ss-badge-p2">
                            <CheckCircle2 size={12} /> Completed
                          </span>
                        ) : (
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
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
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
          <MemberProfileBody member={memberDetail.member} />
        )}
      </Modal>
    </div>
  );
};
