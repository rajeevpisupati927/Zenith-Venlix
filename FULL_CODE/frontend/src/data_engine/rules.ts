/**
 * VIS rule engine: evaluates cleaned household register members against parsed VIS protocol rules.
 * Mirrors FULL_CODE/data_engine/rules.py line-for-line.
 */

import { ParsedBP } from './cleaner';
import { addDaysIso, diffDaysIso, maxIsoDate, TODAY_ISO } from './config';
import { EnrichedRegisterRow } from './mapping';
import { VISProtocolSpec } from './visParser';

export type VisitStatusLiteral = 'overdue' | 'due_today' | 'due_this_week';
export type VisitPriorityLiteral = 1 | 2 | 3;

export interface VisitItem {
  member_id: string;
  due_item: string;
  priority: VisitPriorityLiteral;
  status: VisitStatusLiteral;
  due_date: string | null;
  rule_id: string;
  source_section: string;
  is_high_risk: boolean;
  household_id: string;
  village: string;
  asha_id: string;
}

function classifyGraceStatus(
  dueDate: string,
  today: string,
  graceDays: number,
  horizonDays: number,
): VisitStatusLiteral | null {
  const graceCutoff = addDaysIso(dueDate, graceDays);
  const horizonCutoff = addDaysIso(today, horizonDays);
  if (today > graceCutoff) return 'overdue';
  if (dueDate <= today && today <= graceCutoff) return 'due_today';
  if (today < dueDate && dueDate <= horizonCutoff) return 'due_this_week';
  return null;
}

function bpIsHigh(bp: ParsedBP | null, sysThresh: number, diaThresh: number): boolean {
  if (!bp) return false;
  return bp.systolic >= sysThresh || bp.diastolic >= diaThresh;
}

export function isMemberHighRisk(
  row: EnrichedRegisterRow,
  ageDays: number,
  spec: VISProtocolSpec,
): boolean {
  const t = spec.high_risk_thresholds;
  const c = spec.counting_conventions;

  if (row.pregnant_clean === 'Y') {
    const hb = row.last_hb_gdl_clean;
    if (hb !== null && hb < t.pregnancy_hb_below_gdl) {
      return true;
    }
    if (bpIsHigh(row.last_anc_bp_parsed, t.systolic_at_or_above, t.diastolic_at_or_above)) {
      return true;
    }
  }

  if (ageDays >= 0 && ageDays <= Math.trunc(t.newborn_age_max_days)) {
    return true;
  }

  if (ageDays >= c.muac_age_from_days && ageDays <= c.muac_age_to_days) {
    const muac = row.last_muac_cm_clean;
    if (muac !== null && muac < t.muac_below_cm) {
      return true;
    }
    if (row.bilateral_pitting_oedema_clean === 'Y') {
      return true;
    }
  }

  if (row.ncd_condition_clean === 'HTN' || row.ncd_condition_clean === 'DM' || row.ncd_condition_clean === 'HTN+DM') {
    if (bpIsHigh(row.last_bp_reading_parsed, t.systolic_at_or_above, t.diastolic_at_or_above)) {
      return true;
    }
  }

  return false;
}

export function assignPriority(status: VisitStatusLiteral, highRisk: boolean): VisitPriorityLiteral {
  if (status === 'due_this_week') return 3;
  if (status === 'overdue' || status === 'due_today') {
    return highRisk ? 1 : 2;
  }
  throw new Error(`Unsupported visit status ${status}`);
}

function evalAnc(
  row: EnrichedRegisterRow,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  if (row.pregnant_clean !== 'Y') return [];
  const lmp = row.lmp_date_parsed;
  if (!lmp) return [];

  const doneCount = row.anc_visit_dates_clean.length;
  if (doneCount >= spec.anc_rules.length) return [];

  const nextSeq = doneCount + 1;
  const rule = spec.anc_rules.find((r) => r.sequence_number === nextSeq);
  if (!rule) return [];

  const opens = addDaysIso(lmp, rule.opens_days_since_lmp);
  const closes = addDaysIso(lmp, rule.closes_days_since_lmp);
  const edd = row.edd_date_parsed ?? addDaysIso(lmp, 280);
  const horizon = spec.counting_conventions.upcoming_horizon_days;
  const horizonEnd = addDaysIso(today, horizon);

  let status: VisitStatusLiteral;
  if (today > closes || today > edd) {
    status = 'overdue';
  } else if (opens <= today && today <= closes) {
    status = 'due_today';
  } else if (today < opens && opens <= horizonEnd) {
    status = 'due_this_week';
  } else {
    return [];
  }

  return [
    {
      member_id: row.member_id,
      due_item: rule.item,
      priority: assignPriority(status, highRisk),
      status,
      due_date: opens,
      rule_id: rule.rule_id,
      source_section: rule.source_section,
      is_high_risk: highRisk,
      household_id: row.household_id,
      village: row.village,
      asha_id: row.asha_id,
    },
  ];
}

function evalTd(
  row: EnrichedRegisterRow,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  if (row.pregnant_clean !== 'Y') return [];
  const ancDates = row.anc_visit_dates_clean;
  if (ancDates.length === 0) return [];

  const firstAnc = ancDates[0];
  const tdDoses = row.td_doses_clean;
  const grace = spec.counting_conventions.grace_days;
  const horizon = spec.counting_conventions.upcoming_horizon_days;
  const td2Gap = spec.counting_conventions.td2_gap_days;

  if (row.td_booster_eligible_clean === 'Y') {
    if ('Td-BST' in tdDoses) return [];
    const dueDt = firstAnc;
    const status = classifyGraceStatus(dueDt, today, grace, horizon);
    if (!status) return [];
    return [
      {
        member_id: row.member_id,
        due_item: 'Td-BST',
        priority: assignPriority(status, highRisk),
        status,
        due_date: dueDt,
        rule_id: 'VIS-2.2:Td-BST',
        source_section: 'VIS-2.2',
        is_high_risk: highRisk,
        household_id: row.household_id,
        village: row.village,
        asha_id: row.asha_id,
      },
    ];
  }

  if (!('Td-1' in tdDoses)) {
    const dueDt = firstAnc;
    const status = classifyGraceStatus(dueDt, today, grace, horizon);
    if (!status) return [];
    return [
      {
        member_id: row.member_id,
        due_item: 'Td-1',
        priority: assignPriority(status, highRisk),
        status,
        due_date: dueDt,
        rule_id: 'VIS-2.2:Td-1',
        source_section: 'VIS-2.2',
        is_high_risk: highRisk,
        household_id: row.household_id,
        village: row.village,
        asha_id: row.asha_id,
      },
    ];
  }

  if (!('Td-2' in tdDoses)) {
    const td1Date = tdDoses['Td-1'];
    if (!td1Date) return [];
    const dueDt = addDaysIso(td1Date, td2Gap);
    const status = classifyGraceStatus(dueDt, today, grace, horizon);
    if (!status) return [];
    return [
      {
        member_id: row.member_id,
        due_item: 'Td-2',
        priority: assignPriority(status, highRisk),
        status,
        due_date: dueDt,
        rule_id: 'VIS-2.2:Td-2',
        source_section: 'VIS-2.2',
        is_high_risk: highRisk,
        household_id: row.household_id,
        village: row.village,
        asha_id: row.asha_id,
      },
    ];
  }

  return [];
}

function evalHrp(
  row: EnrichedRegisterRow,
  today: string,
  spec: VISProtocolSpec,
): VisitItem[] {
  if (row.pregnant_clean !== 'Y') return [];
  const t = spec.high_risk_thresholds;
  const hb = row.last_hb_gdl_clean;
  const bp = row.last_anc_bp_parsed;
  const isHrp =
    (hb !== null && hb < t.pregnancy_hb_below_gdl) ||
    bpIsHigh(bp, t.systolic_at_or_above, t.diastolic_at_or_above);
  if (!isHrp) return [];
  return [
    {
      member_id: row.member_id,
      due_item: 'HRP-followup',
      priority: 1,
      status: 'due_today',
      due_date: today,
      rule_id: 'VIS-2.3:HRP-followup',
      source_section: 'VIS-2.3',
      is_high_risk: true,
      household_id: row.household_id,
      village: row.village,
      asha_id: row.asha_id,
    },
  ];
}

function evalVaccines(
  row: EnrichedRegisterRow,
  ageDays: number,
  dob: string,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  const c = spec.counting_conventions;
  if (ageDays < 0 || ageDays > c.vaccine_list_age_to_days) return [];

  const got = row.child_vaccines_clean;
  const grace = c.grace_days;
  const horizon = c.upcoming_horizon_days;
  const horizonEnd = addDaysIso(today, horizon);
  const items: VisitItem[] = [];

  for (const rule of spec.vaccine_rules) {
    if (rule.item in got) continue;
    if (rule.previous_dose !== null && !(rule.previous_dose in got)) continue;

    const notAfterDays = rule.not_after_age_days ?? c.vaccine_list_age_to_days;
    if (ageDays > notAfterDays) continue;

    let dueDt = addDaysIso(dob, rule.due_from_age_days);
    if (rule.previous_dose !== null && rule.min_gap_days !== null) {
      const prevDt = got[rule.previous_dose];
      if (!prevDt) continue;
      dueDt = maxIsoDate(dueDt, addDaysIso(prevDt, rule.min_gap_days));
    }

    const notAfterDt = addDaysIso(dob, notAfterDays);
    if (dueDt > notAfterDt) continue;

    let status: VisitStatusLiteral;
    if (today > addDaysIso(dueDt, grace) || today >= notAfterDt) {
      status = 'overdue';
    } else if (dueDt <= today) {
      status = 'due_today';
    } else if (today < dueDt && dueDt <= horizonEnd) {
      status = 'due_this_week';
    } else {
      continue;
    }

    items.push({
      member_id: row.member_id,
      due_item: rule.item,
      priority: assignPriority(status, highRisk),
      status,
      due_date: dueDt,
      rule_id: rule.rule_id,
      source_section: rule.source_section,
      is_high_risk: highRisk,
      household_id: row.household_id,
      village: row.village,
      asha_id: row.asha_id,
    });
  }

  return items;
}

function evalHbnc(
  row: EnrichedRegisterRow,
  ageDays: number,
  dob: string,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  const c = spec.counting_conventions;
  if (ageDays < 0 || ageDays > c.hbnc_age_to_days) return [];

  const pod = row.place_of_delivery_clean;
  if (!(pod in spec.hbnc_schedules)) return [];

  const visitDays = spec.hbnc_schedules[pod].visit_days;
  const doneDays = new Set(row.hbnc_visits_done_clean);
  const horizon = c.upcoming_horizon_days;
  const horizonEnd = addDaysIso(today, horizon);

  const scheduled = visitDays.map((d) => [d, addDaysIso(dob, d - 1)] as const);
  const onOrBefore = scheduled.filter(([, dt]) => dt <= today);
  if (onOrBefore.length > 0) {
    const [latestDay, latestDt] = onOrBefore[onOrBefore.length - 1];
    if (!doneDays.has(latestDay)) {
      const status: VisitStatusLiteral = latestDt < today ? 'overdue' : 'due_today';
      return [
        {
          member_id: row.member_id,
          due_item: `HBNC-D${latestDay}`,
          priority: assignPriority(status, highRisk),
          status,
          due_date: latestDt,
          rule_id: `VIS-4.1:${pod}:D${latestDay}`,
          source_section: 'VIS-4.1',
          is_high_risk: highRisk,
          household_id: row.household_id,
          village: row.village,
          asha_id: row.asha_id,
        },
      ];
    }
  }

  const afterToday = scheduled.filter(([, dt]) => dt > today);
  if (afterToday.length > 0) {
    const [nextDay, nextDt] = afterToday[0];
    if (nextDt <= horizonEnd && !doneDays.has(nextDay)) {
      return [
        {
          member_id: row.member_id,
          due_item: `HBNC-D${nextDay}`,
          priority: assignPriority('due_this_week', highRisk),
          status: 'due_this_week',
          due_date: nextDt,
          rule_id: `VIS-4.1:${pod}:D${nextDay}`,
          source_section: 'VIS-4.1',
          is_high_risk: highRisk,
          household_id: row.household_id,
          village: row.village,
          asha_id: row.asha_id,
        },
      ];
    }
  }

  return [];
}

function evalMuac(
  row: EnrichedRegisterRow,
  ageDays: number,
  dob: string,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  const c = spec.counting_conventions;
  const lookaheadFrom = c.muac_age_from_days - c.upcoming_horizon_days;
  if (ageDays < lookaheadFrom || ageDays > c.muac_age_to_days) return [];

  const lastMuacDt = row.last_muac_date_parsed;
  const dueDt =
    lastMuacDt !== null
      ? addDaysIso(lastMuacDt, c.followup_interval_days)
      : addDaysIso(dob, c.muac_age_from_days);

  const status = classifyGraceStatus(dueDt, today, c.grace_days, c.upcoming_horizon_days);
  if (!status) return [];

  return [
    {
      member_id: row.member_id,
      due_item: 'MUAC-check',
      priority: assignPriority(status, highRisk),
      status,
      due_date: dueDt,
      rule_id: 'VIS-5.2:MUAC-check',
      source_section: 'VIS-5.2',
      is_high_risk: highRisk,
      household_id: row.household_id,
      village: row.village,
      asha_id: row.asha_id,
    },
  ];
}

function evalNcd(
  row: EnrichedRegisterRow,
  today: string,
  spec: VISProtocolSpec,
  highRisk: boolean,
): VisitItem[] {
  const cond = row.ncd_condition_clean;
  if (cond !== 'HTN' && cond !== 'DM' && cond !== 'HTN+DM') return [];

  const c = spec.counting_conventions;
  const items: VisitItem[] = [];
  const checks: Array<[string, string | null, string]> = [];
  if (cond.includes('HTN')) {
    checks.push(['BP-followup', row.last_bp_check_date_parsed, 'VIS-5.3:BP-followup']);
  }
  if (cond.includes('DM')) {
    checks.push(['Sugar-followup', row.last_sugar_check_date_parsed, 'VIS-5.3:Sugar-followup']);
  }

  for (const [dueItem, lastDt, ruleId] of checks) {
    let status: VisitStatusLiteral;
    let dueDt: string | null;
    if (lastDt === null) {
      status = 'overdue';
      dueDt = null;
    } else {
      dueDt = addDaysIso(lastDt, c.followup_interval_days);
      const cls = classifyGraceStatus(dueDt, today, c.grace_days, c.upcoming_horizon_days);
      if (!cls) continue;
      status = cls;
    }

    items.push({
      member_id: row.member_id,
      due_item: dueItem,
      priority: assignPriority(status, highRisk),
      status,
      due_date: dueDt,
      rule_id: ruleId,
      source_section: 'VIS-5.3',
      is_high_risk: highRisk,
      household_id: row.household_id,
      village: row.village,
      asha_id: row.asha_id,
    });
  }

  return items;
}

export function evaluateMember(
  row: EnrichedRegisterRow,
  spec: VISProtocolSpec,
  today: string = TODAY_ISO,
): VisitItem[] {
  const dob = row.dob_date;
  if (!dob) return [];

  const ageDays = diffDaysIso(today, dob);
  const highRisk = isMemberHighRisk(row, ageDays, spec);

  return [
    ...evalAnc(row, today, spec, highRisk),
    ...evalTd(row, today, spec, highRisk),
    ...evalHrp(row, today, spec),
    ...evalVaccines(row, ageDays, dob, today, spec, highRisk),
    ...evalHbnc(row, ageDays, dob, today, spec, highRisk),
    ...evalMuac(row, ageDays, dob, today, spec, highRisk),
    ...evalNcd(row, today, spec, highRisk),
  ];
}

export function evaluateRegister(
  cleanedRows: EnrichedRegisterRow[],
  spec: VISProtocolSpec,
  today: string = TODAY_ISO,
): VisitItem[] {
  const allItems: VisitItem[] = [];
  const seenKeys = new Set<string>();

  for (const row of cleanedRows) {
    for (const item of evaluateMember(row, spec, today)) {
      const key = `${item.member_id}\u0000${item.due_item}`;
      if (seenKeys.has(key)) {
        throw new Error(`Duplicate visit item generated for (${item.member_id}, ${item.due_item}) (rule ${item.rule_id})`);
      }
      seenKeys.add(key);
      allItems.push(item);
    }
  }

  allItems.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.member_id !== b.member_id) return a.member_id < b.member_id ? -1 : 1;
    if (a.due_item !== b.due_item) return a.due_item < b.due_item ? -1 : 1;
    return 0;
  });

  return allItems;
}
