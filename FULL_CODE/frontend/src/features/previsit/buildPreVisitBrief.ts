import fieldContentData from '../fieldContent/fieldContent.json';
import { diffDaysIso } from '../../data_engine/config';
import { MemberProfileOut, VisitItemOut, VisitPriority, VisitStatus } from '../../types/domain';

export interface BriefExcerpt {
  section_id: string;
  text: string;
}

export interface BriefCheckItem extends BriefExcerpt {
  due_item: string;
}

export interface BriefVisitExplanation {
  priority_category: 'P1_URGENT_HIGH_RISK' | 'P2_OVERDUE_OR_DUE_TODAY' | 'P3_UPCOMING_THIS_WEEK';
  rule_id: string;
  rule_version: string;
  rule_approval_status: 'UNAPPROVED_DRAFT';
  requires_human_review: true;
  human_readable_explanation: string;
  protocol_section_ids: string[];
}

export interface BriefDueItem {
  due_item: string;
  status: VisitStatus;
  due_date: string | null;
  priority: VisitPriority;
  rule_id: string;
  source_section: string;
  is_high_risk: boolean;
  reason: BriefVisitExplanation;
}

export interface BriefReading {
  label: string;
  value: string;
  date: string | null;
  threshold: BriefExcerpt;
}

export interface BriefDataQualityFlag {
  flag_type: 'MISSING_REQUIRED_DATE' | 'INVALID_DATE' | 'MISSING_REFERENCE' | 'CONFLICTING_RECORD';
  field: string;
  severity: 'warning' | 'info';
  message: string;
}

export type DangerGroupKey = 'pregnant' | 'postnatal' | 'newborn' | 'child_under_5' | 'ncd_adult';

export interface PreVisitBrief {
  statusLabel: string;
  who: {
    member_id: string;
    name: string;
    age_days: number | null;
    age_label: string;
    relation: string;
    household_id: string;
    house_no: string;
    village: string;
  };
  groups: DangerGroupKey[];
  dueItems: BriefDueItem[];
  checks: BriefCheckItem[];
  askAbout: BriefExcerpt[];
  lastReadings: BriefReading[];
  dataQuality: BriefDataQualityFlag[];
}

export type PreVisitMemberInput = Partial<MemberProfileOut> & {
  days_since_delivery?: number | null;
};

interface FieldContentShape {
  statusLabel: string;
  briefMap: Record<string, BriefExcerpt[]>;
  dangerSignsByGroup: Record<DangerGroupKey, BriefExcerpt[]>;
  thresholds: Record<string, BriefExcerpt>;
}

const CONTENT = fieldContentData as FieldContentShape;

const PRIORITY_CATEGORY_MAP: Record<VisitPriority, BriefVisitExplanation['priority_category']> = {
  1: 'P1_URGENT_HIGH_RISK',
  2: 'P2_OVERDUE_OR_DUE_TODAY',
  3: 'P3_UPCOMING_THIS_WEEK',
};

function parseBpString(raw: string | null | undefined): { systolic: number; diastolic: number } | null {
  const val = String(raw ?? '').trim();
  const match = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(val);
  if (!match) return null;
  const systolic = Number.parseInt(match[1], 10);
  const diastolic = Number.parseInt(match[2], 10);
  if (systolic <= 0 || diastolic <= 0) return null;
  return { systolic, diastolic };
}

function safeDiffDays(aIso: string, bIso: string): number | null {
  try {
    return diffDaysIso(aIso, bIso);
  } catch {
    return null;
  }
}

function computeAgeDays(member: PreVisitMemberInput, today: string): number | null {
  if (typeof member.age_days === 'number' && Number.isFinite(member.age_days)) {
    return member.age_days;
  }
  if (member.dob) {
    const diff = safeDiffDays(today, member.dob);
    if (diff !== null && diff >= 0) return diff;
  }
  return null;
}

function formatAgeLabel(ageDays: number | null): string {
  if (ageDays === null || !Number.isFinite(ageDays) || ageDays < 0) {
    return 'Age not recorded';
  }
  if (ageDays <= 60) {
    return `${ageDays} day${ageDays === 1 ? '' : 's'}`;
  }
  if (ageDays < 730) {
    const months = Math.floor(ageDays / 30);
    return `${months} month${months === 1 ? '' : 's'}`;
  }
  const years = Math.floor(ageDays / 365);
  return `${years} year${years === 1 ? '' : 's'}`;
}

function explainVisitItem(item: VisitItemOut): BriefVisitExplanation {
  const priorityCategory = PRIORITY_CATEGORY_MAP[item.priority] ?? 'P3_UPCOMING_THIS_WEEK';
  const dueClause = item.due_date ? ` (due ${item.due_date})` : ' (no prior check date recorded)';
  const riskClause = item.is_high_risk
    ? ' Elevated to Priority 1 due to VIS-5.1 high-risk criteria.'
    : ` Assigned Priority ${item.priority} (${priorityCategory}).`;
  return {
    priority_category: priorityCategory,
    rule_id: item.rule_id,
    rule_version: 'VIS-1.0',
    rule_approval_status: 'UNAPPROVED_DRAFT',
    requires_human_review: true,
    human_readable_explanation: `${item.due_item} is ${item.status.replace(/_/g, ' ')}${dueClause} under rule ${item.rule_id} (${item.source_section}).${riskClause} Clinician/ASHA review required.`,
    protocol_section_ids: [item.source_section],
  };
}

function extractQualityFlags(member: PreVisitMemberInput, today: string): BriefDataQualityFlag[] {
  const flags: BriefDataQualityFlag[] = [];
  if (!String(member.household_id ?? '').trim()) {
    flags.push({
      flag_type: 'MISSING_REFERENCE',
      field: 'household_id',
      severity: 'warning',
      message: 'Missing household_id reference on member record',
    });
  }
  if (!String(member.asha_id ?? '').trim()) {
    flags.push({
      flag_type: 'MISSING_REFERENCE',
      field: 'asha_id',
      severity: 'warning',
      message: 'Missing assigned asha_id on member record',
    });
  }
  if (!member.dob) {
    flags.push({
      flag_type: 'MISSING_REQUIRED_DATE',
      field: 'dob',
      severity: 'warning',
      message: 'Missing or invalid date of birth prevents age-based VIS checks',
    });
  } else if (member.dob > today) {
    flags.push({
      flag_type: 'INVALID_DATE',
      field: 'dob',
      severity: 'warning',
      message: `Date of birth (${member.dob}) is after operational date (${today})`,
    });
  }

  const sex = String(member.sex ?? '').trim().toUpperCase();
  const preg = String(member.pregnant ?? '').trim().toUpperCase();
  if (preg === 'Y') {
    if (sex === 'M') {
      flags.push({
        flag_type: 'CONFLICTING_RECORD',
        field: 'pregnant',
        severity: 'warning',
        message: "Member marked pregnant='Y' while sex='M'",
      });
    }
    if (!member.lmp_date) {
      flags.push({
        flag_type: 'MISSING_REQUIRED_DATE',
        field: 'lmp_date',
        severity: 'warning',
        message: 'Pregnant member is missing LMP date needed for ANC scheduling',
      });
    }
    if (member.lmp_date && member.edd && member.lmp_date > member.edd) {
      flags.push({
        flag_type: 'CONFLICTING_RECORD',
        field: 'edd',
        severity: 'warning',
        message: `EDD (${member.edd}) precedes LMP date (${member.lmp_date})`,
      });
    }
  }

  const ncd = String(member.ncd_condition ?? '').trim().toUpperCase();
  if (ncd.includes('HTN') && !member.last_bp_check_date) {
    flags.push({
      flag_type: 'MISSING_REQUIRED_DATE',
      field: 'last_bp_check_date',
      severity: 'warning',
      message: 'Hypertension record missing last BP check date',
    });
  }
  if (ncd.includes('DM') && !member.last_sugar_check_date) {
    flags.push({
      flag_type: 'MISSING_REQUIRED_DATE',
      field: 'last_sugar_check_date',
      severity: 'warning',
      message: 'Diabetes record missing last blood sugar check date',
    });
  }

  const bpCheck = parseBpString(member.last_anc_bp ?? member.last_bp_reading);
  if (bpCheck && bpCheck.systolic <= bpCheck.diastolic) {
    flags.push({
      flag_type: 'CONFLICTING_RECORD',
      field: 'bp_reading',
      severity: 'warning',
      message: 'Conflicting blood pressure reading (systolic <= diastolic)',
    });
  }

  return flags;
}

function resolveBriefExcerpts(dueItem: string): BriefExcerpt[] {
  if (dueItem in CONTENT.briefMap) {
    return CONTENT.briefMap[dueItem];
  }
  if (dueItem.startsWith('ANC-')) return CONTENT.briefMap['ANC-*'] ?? [];
  if (dueItem.startsWith('HBNC-')) return CONTENT.briefMap['HBNC-D*'] ?? [];
  if (dueItem.startsWith('Td-')) return CONTENT.briefMap['Td-*'] ?? [];
  return [];
}

function detectDangerGroups(
  member: PreVisitMemberInput,
  ageDays: number | null,
  dueItems: readonly VisitItemOut[],
): DangerGroupKey[] {
  const groups: DangerGroupKey[] = [];
  const preg = String(member.pregnant ?? '').trim().toUpperCase();
  const ncd = String(member.ncd_condition ?? '').trim().toUpperCase();
  const codes = dueItems.map((d) => d.due_item);

  const isPregnant =
    preg === 'Y' ||
    codes.some((c) => c.startsWith('ANC-') || c.startsWith('Td-') || c === 'HRP-followup');
  if (isPregnant) groups.push('pregnant');

  const isPostnatal =
    !isPregnant &&
    ((typeof member.days_since_delivery === 'number' &&
      member.days_since_delivery >= 0 &&
      member.days_since_delivery <= 42) ||
      (Boolean(member.place_of_delivery) && ageDays !== null && ageDays > 3650));
  if (isPostnatal) groups.push('postnatal');

  const isNewborn =
    (ageDays !== null && ageDays >= 0 && ageDays <= 42) || codes.some((c) => c.startsWith('HBNC-D'));
  if (isNewborn) groups.push('newborn');

  const isChildUnder5 =
    !isNewborn &&
    ((ageDays !== null && ageDays > 42 && ageDays < 1827) ||
      codes.some((c) => c === 'MUAC-check' || /^(Penta|OPV|RVV|fIPV|PCV|MR|DPT|BCG|HepB)/.test(c)));
  if (isChildUnder5) groups.push('child_under_5');

  const isNcdAdult =
    Boolean(ncd) || codes.some((c) => c === 'BP-followup' || c === 'Sugar-followup');
  if (isNcdAdult) groups.push('ncd_adult');

  return groups;
}

function buildLastReadings(member: PreVisitMemberInput): BriefReading[] {
  const readings: BriefReading[] = [];
  const preg = String(member.pregnant ?? '').trim().toUpperCase();

  if (member.last_anc_bp) {
    readings.push({
      label: 'Last ANC BP',
      value: member.last_anc_bp,
      date: null,
      threshold: CONTENT.thresholds.bp_pregnancy,
    });
  }

  if (member.last_hb_gdl !== null && member.last_hb_gdl !== undefined) {
    const threshold =
      member.last_hb_gdl < 7.0
        ? CONTENT.thresholds.hb_pregnancy_severe
        : CONTENT.thresholds.hb_pregnancy_moderate;
    readings.push({
      label: 'Last Hb',
      value: `${member.last_hb_gdl} g/dL`,
      date: null,
      threshold,
    });
  }

  if (member.last_muac_cm !== null && member.last_muac_cm !== undefined) {
    const threshold =
      member.last_muac_cm < 11.5 ? CONTENT.thresholds.muac_sam : CONTENT.thresholds.muac_mam;
    readings.push({
      label: 'Last MUAC',
      value: `${member.last_muac_cm} cm`,
      date: member.last_muac_date ?? null,
      threshold,
    });
  }

  if (member.last_bp_reading) {
    const parsed = parseBpString(member.last_bp_reading);
    let threshold = CONTENT.thresholds.bp_ncd_high;
    if (preg === 'Y') {
      threshold = CONTENT.thresholds.bp_pregnancy;
    } else if (parsed && (parsed.systolic >= 180 || parsed.diastolic >= 110)) {
      threshold = CONTENT.thresholds.bp_ncd_severe;
    }
    readings.push({
      label: 'Last BP',
      value: member.last_bp_reading,
      date: member.last_bp_check_date ?? null,
      threshold,
    });
  }

  if (member.last_rbs_mg_dl !== null && member.last_rbs_mg_dl !== undefined) {
    const threshold =
      member.last_rbs_mg_dl < 70 ? CONTENT.thresholds.sugar_low : CONTENT.thresholds.sugar_high;
    readings.push({
      label: 'Last blood sugar (RBS)',
      value: `${member.last_rbs_mg_dl} mg/dl`,
      date: member.last_sugar_check_date ?? null,
      threshold,
    });
  }

  return readings;
}

export function buildPreVisitBrief(
  member: PreVisitMemberInput,
  visitItems: readonly VisitItemOut[],
  today: string,
): PreVisitBrief {
  const safeMember = member ?? {};
  const memberId = String(safeMember.member_id ?? visitItems[0]?.member_id ?? '');
  const ageDays = computeAgeDays(safeMember, today);

  const memberVisits = visitItems
    .filter((v) => !memberId || !v.member_id || v.member_id === memberId)
    .slice()
    .sort((a, b) => a.priority - b.priority);

  const dueItems: BriefDueItem[] = memberVisits.map((v) => ({
    due_item: v.due_item,
    status: v.status,
    due_date: v.due_date,
    priority: v.priority,
    rule_id: v.rule_id,
    source_section: v.source_section,
    is_high_risk: v.is_high_risk,
    reason: explainVisitItem(v),
  }));

  const checks: BriefCheckItem[] = [];
  const seenChecks = new Set<string>();
  for (const item of dueItems) {
    for (const excerpt of resolveBriefExcerpts(item.due_item)) {
      const key = `${excerpt.section_id}::${excerpt.text}`;
      if (seenChecks.has(key)) continue;
      seenChecks.add(key);
      checks.push({
        due_item: item.due_item,
        section_id: excerpt.section_id,
        text: excerpt.text,
      });
    }
  }

  const groups = detectDangerGroups(safeMember, ageDays, memberVisits);
  const askAbout: BriefExcerpt[] = [];
  const seenDanger = new Set<string>();
  for (const group of groups) {
    for (const excerpt of CONTENT.dangerSignsByGroup[group] ?? []) {
      const key = `${excerpt.section_id}::${excerpt.text}`;
      if (seenDanger.has(key)) continue;
      seenDanger.add(key);
      askAbout.push(excerpt);
    }
  }

  return {
    statusLabel: CONTENT.statusLabel,
    who: {
      member_id: memberId,
      name: String(safeMember.name ?? visitItems[0]?.member_name ?? 'Member'),
      age_days: ageDays,
      age_label: formatAgeLabel(ageDays),
      relation: String(safeMember.relation ?? '').trim(),
      household_id: String(safeMember.household_id ?? visitItems[0]?.household_id ?? ''),
      house_no: String(safeMember.house_no ?? visitItems[0]?.house_no ?? ''),
      village: String(safeMember.village ?? visitItems[0]?.village ?? ''),
    },
    groups,
    dueItems,
    checks,
    askAbout,
    lastReadings: buildLastReadings(safeMember),
    dataQuality: extractQualityFlags(safeMember, today),
  };
}
