/**
 * Deterministic explanation builder and data-quality flag extractor for VIS prioritization
 * mirroring FULL_CODE/data_engine/prioritization_explain.py.
 *
 * Strictly diagnostic and traceable:
 * - Never alters P1/P2/P3 priorities, overdue status, or clinical danger rules.
 * - Preserves UNAPPROVED_DRAFT approval status and enforces human-review framing.
 * - Never invokes LLMs or invents missing dates/readings.
 */

import { DataQualityFlag, TriggeringFact, VisitExplanation } from '../types/domain';
import { AuditEvent } from './cleaner';
import { EnrichedRegisterRow } from './mapping';
import { VisitItem } from './rules';

export const VIS_RULE_VERSION = 'VIS-1.0';
export const VIS_RULE_APPROVAL_STATUS = 'UNAPPROVED_DRAFT' as const;
export const VIS_REQUIRES_HUMAN_REVIEW = true;

const PRIORITY_CATEGORY_MAP: Record<number, VisitExplanation['priority_category']> = {
  1: 'P1_URGENT_HIGH_RISK',
  2: 'P2_OVERDUE_OR_DUE_TODAY',
  3: 'P3_UPCOMING_THIS_WEEK',
};

export function buildVisitExplanation(
  item: VisitItem,
  memberRow: EnrichedRegisterRow | undefined,
  evaluationDateIso: string,
  evaluatedAtIso?: string,
): VisitExplanation {
  const visitKey = `${item.member_id}::${item.due_item}`;
  const priorityCategory = PRIORITY_CATEGORY_MAP[item.priority] ?? 'P3_UPCOMING_THIS_WEEK';

  const facts: TriggeringFact[] = [
    {
      field: 'visit_status',
      label: 'VIS Schedule Status',
      value: item.status,
      source_column: 'computed_schedule',
    },
  ];
  if (item.due_date) {
    facts.push({
      field: 'due_date',
      label: 'Computed Due Date',
      value: item.due_date,
      source_column: 'computed_schedule',
    });
  }
  if (item.is_high_risk) {
    facts.push({
      field: 'is_high_risk',
      label: 'VIS-5.1 High-Risk Flag',
      value: 'true',
      source_column: 'vis_5_1_high_risk',
    });
  }

  if (memberRow) {
    const sec = item.source_section;
    if (sec === 'VIS-2.1' || sec === 'VIS-2.2' || sec === 'VIS-2.3') {
      if (memberRow.pregnant_clean) {
        facts.push({ field: 'pregnant', label: 'Pregnant', value: memberRow.pregnant_clean, source_column: 'pregnant' });
      }
      if (memberRow.lmp_date_parsed) {
        facts.push({ field: 'lmp_date', label: 'LMP Date', value: memberRow.lmp_date_parsed, source_column: 'lmp_date' });
      }
      if (memberRow.edd_date_parsed) {
        facts.push({ field: 'edd', label: 'EDD', value: memberRow.edd_date_parsed, source_column: 'edd' });
      }
      if (memberRow.last_hb_gdl_clean !== null) {
        facts.push({
          field: 'last_hb_gdl',
          label: 'Last Hb (g/dL)',
          value: String(memberRow.last_hb_gdl_clean),
          source_column: 'last_hb_gdl',
        });
      }
      if (memberRow.last_anc_bp_parsed) {
        facts.push({
          field: 'last_anc_bp',
          label: 'Last ANC BP',
          value: memberRow.last_anc_bp_parsed.normalized_str,
          source_column: 'last_anc_bp',
        });
      }
    } else if (sec === 'VIS-3.1') {
      if (memberRow.dob_date) {
        facts.push({ field: 'dob', label: 'Date of Birth', value: memberRow.dob_date, source_column: 'dob' });
      }
    } else if (sec === 'VIS-4.1') {
      if (memberRow.place_of_delivery_clean) {
        facts.push({
          field: 'place_of_delivery',
          label: 'Place of Delivery',
          value: memberRow.place_of_delivery_clean,
          source_column: 'place_of_delivery',
        });
      }
    } else if (sec === 'VIS-5.2') {
      if (memberRow.last_muac_cm_clean !== null) {
        facts.push({
          field: 'last_muac_cm',
          label: 'Last MUAC (cm)',
          value: String(memberRow.last_muac_cm_clean),
          source_column: 'last_muac_cm',
        });
      }
      if (memberRow.last_muac_date_parsed) {
        facts.push({
          field: 'last_muac_date',
          label: 'Last MUAC Date',
          value: memberRow.last_muac_date_parsed,
          source_column: 'last_muac_date',
        });
      }
    } else if (sec === 'VIS-5.3') {
      if (memberRow.ncd_condition_clean) {
        facts.push({
          field: 'ncd_condition',
          label: 'NCD Condition',
          value: memberRow.ncd_condition_clean,
          source_column: 'ncd_condition',
        });
      }
      if (memberRow.last_bp_check_date_parsed) {
        facts.push({
          field: 'last_bp_check_date',
          label: 'Last BP Check',
          value: memberRow.last_bp_check_date_parsed,
          source_column: 'last_bp_check_date',
        });
      }
      if (memberRow.last_sugar_check_date_parsed) {
        facts.push({
          field: 'last_sugar_check_date',
          label: 'Last Sugar Check',
          value: memberRow.last_sugar_check_date_parsed,
          source_column: 'last_sugar_check_date',
        });
      }
    }
  }

  const dueClause = item.due_date ? ` (due ${item.due_date})` : ' (no prior check date recorded)';
  const riskClause = item.is_high_risk
    ? ' Elevated to Priority 1 due to VIS-5.1 high-risk criteria.'
    : ` Assigned Priority ${item.priority} (${priorityCategory}).`;

  return {
    priority_category: priorityCategory,
    rule_id: item.rule_id,
    rule_version: VIS_RULE_VERSION,
    rule_approval_status: VIS_RULE_APPROVAL_STATUS,
    requires_human_review: VIS_REQUIRES_HUMAN_REVIEW,
    human_readable_explanation: `${item.due_item} is ${item.status.replace(/_/g, ' ')}${dueClause} under rule ${item.rule_id} (${item.source_section}).${riskClause} Clinician/ASHA review required.`,
    triggering_facts: facts,
    source_record_ids: {
      member_id: item.member_id,
      household_id: item.household_id,
      asha_id: item.asha_id,
      visit_key: visitKey,
    },
    protocol_section_ids: [item.source_section],
    evaluation_timestamp: evaluatedAtIso ?? `${evaluationDateIso}T00:00:00Z`,
  };
}

export function extractMemberDataQualityFlags(
  memberRow: EnrichedRegisterRow,
  memberAuditEvents: AuditEvent[],
  referenceDateIso: string,
): DataQualityFlag[] {
  const mid = memberRow.member_id;
  const flags: DataQualityFlag[] = [];
  const seen = new Set<string>();

  const addFlag = (
    flagType: DataQualityFlag['flag_type'],
    field: string,
    message: string,
    rawValue?: string | null,
    severity: DataQualityFlag['severity'] = 'warning',
  ) => {
    const rawStr = rawValue == null ? '' : String(rawValue);
    const dedupKey = `${flagType}::${field}::${rawStr}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    flags.push({
      flag_type: flagType,
      field,
      severity,
      message,
      raw_value: rawStr || null,
      source_record_id: mid,
      clinical_danger_override: false,
    });
  };

  for (const ev of memberAuditEvents) {
    if (ev.action === 'clear_invalid_date') {
      addFlag('INVALID_DATE', ev.column, `Invalid date in '${ev.column}': ${ev.details}`, ev.raw_value);
    } else if (ev.action === 'missing_dose_date') {
      addFlag(
        'MISSING_REQUIRED_DATE',
        ev.column,
        `Recorded dose in '${ev.column}' is missing administration date`,
        ev.raw_value,
      );
    } else if (ev.category === 'deduplicated') {
      addFlag(
        'DUPLICATE_OPERATIONAL_RECORD',
        ev.column,
        `Duplicate operational token collapsed in '${ev.column}'`,
        ev.raw_value,
        'info',
      );
    } else if (
      ev.category === 'unknown_code' ||
      ev.category === 'placeholder_unrecorded' ||
      ev.action === 'clear_invalid_bp' ||
      ev.action === 'clear_invalid_number' ||
      ev.action === 'clear_unexpected_flag' ||
      ev.action === 'clear_unexpected_code'
    ) {
      addFlag(
        'UNVERIFIED_VALUE',
        ev.column,
        `Unverified or placeholder value in '${ev.column}': ${ev.details}`,
        ev.raw_value,
      );
    } else if (ev.action === 'flag_inverted_bp') {
      addFlag(
        'CONFLICTING_RECORD',
        ev.column,
        `Conflicting blood pressure reading in '${ev.column}' (systolic <= diastolic)`,
        ev.raw_value,
      );
    } else if (ev.category === 'mapping_mismatch') {
      addFlag(
        'MISSING_REFERENCE',
        ev.column,
        `Mapping inconsistency in '${ev.column}': ${ev.details}`,
        ev.raw_value,
      );
    }
  }

  if (!memberRow.household_id.trim()) {
    addFlag('MISSING_REFERENCE', 'household_id', 'Missing household_id reference on member record');
  }
  if (!memberRow.asha_id.trim()) {
    addFlag('MISSING_REFERENCE', 'asha_id', 'Missing assigned asha_id on member record');
  }

  if (!memberRow.dob_date) {
    addFlag(
      'MISSING_REQUIRED_DATE',
      'dob',
      'Missing or invalid date of birth prevents age-based VIS checks',
      memberRow.dob,
    );
  } else if (memberRow.dob_date > referenceDateIso) {
    addFlag(
      'INVALID_DATE',
      'dob',
      `Date of birth (${memberRow.dob_date}) is after operational date (${referenceDateIso})`,
      memberRow.dob_date,
    );
  }

  const sex = memberRow.sex.trim().toUpperCase();
  const preg = memberRow.pregnant_clean.trim().toUpperCase();
  if (preg === 'Y') {
    if (sex === 'M') {
      addFlag('CONFLICTING_RECORD', 'pregnant', "Member marked pregnant='Y' while sex='M'", 'Y/M');
    }
    if (!memberRow.lmp_date_parsed) {
      addFlag(
        'MISSING_REQUIRED_DATE',
        'lmp_date',
        'Pregnant member is missing LMP date needed for ANC scheduling',
      );
    }
    if (
      memberRow.lmp_date_parsed &&
      memberRow.edd_date_parsed &&
      memberRow.lmp_date_parsed > memberRow.edd_date_parsed
    ) {
      addFlag(
        'CONFLICTING_RECORD',
        'edd',
        `EDD (${memberRow.edd_date_parsed}) precedes LMP date (${memberRow.lmp_date_parsed})`,
        `${memberRow.lmp_date_parsed}->${memberRow.edd_date_parsed}`,
      );
    }
  }

  const ncd = memberRow.ncd_condition_clean.trim().toUpperCase();
  if (ncd.includes('HTN') && !memberRow.last_bp_check_date_parsed) {
    addFlag('MISSING_REQUIRED_DATE', 'last_bp_check_date', 'Hypertension record missing last BP check date');
  }
  if (ncd.includes('DM') && !memberRow.last_sugar_check_date_parsed) {
    addFlag(
      'MISSING_REQUIRED_DATE',
      'last_sugar_check_date',
      'Diabetes record missing last blood sugar check date',
    );
  }

  return flags;
}
