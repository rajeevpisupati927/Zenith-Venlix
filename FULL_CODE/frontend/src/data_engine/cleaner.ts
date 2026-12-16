/**
 * Data cleaning, normalization, and audit reporting
 * mirroring FULL_CODE/data_engine/cleaner.py (VIS-1.4).
 */

import { parseIsoEpochDay } from './config';
import { DatedCodeEntry, RawRegisterRow } from './loader';

export const CANONICAL_VACCINES = [
  'BCG',
  'HepB-0',
  'OPV-0',
  'OPV-1',
  'OPV-2',
  'OPV-3',
  'Penta-1',
  'Penta-2',
  'Penta-3',
  'RVV-1',
  'RVV-2',
  'RVV-3',
  'fIPV-1',
  'fIPV-2',
  'fIPV-3',
  'PCV-1',
  'PCV-2',
  'PCV-B',
  'MR-1',
  'MR-2',
  'OPV-B',
  'DPT-B1',
  'DPT-B2',
] as const;

export const CANONICAL_TD_CODES = ['Td-1', 'Td-2', 'Td-BST'] as const;

export function alnumKey(code: string): string {
  return String(code).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const CANONICAL_VACCINE_MAP: Record<string, string> = Object.fromEntries(
  CANONICAL_VACCINES.map((c) => [alnumKey(c), c]),
);

export const CANONICAL_TD_MAP: Record<string, string> = Object.fromEntries(
  CANONICAL_TD_CODES.map((c) => [alnumKey(c), c]),
);

export interface AuditEvent {
  member_id: string;
  column: string;
  category: string;
  action: string;
  raw_value: string;
  cleaned_value: string;
  details: string;
}

export interface ParsedBP {
  systolic: number;
  diastolic: number;
  normalized_str: string;
}

export interface RejectedRecord {
  member_id: string;
  reason: string;
  raw_row: Record<string, unknown>;
}

export class CleaningAuditReport {
  total_rows_input: number;
  total_rows_output = 0;
  events: AuditEvent[] = [];
  rejected_records: RejectedRecord[] = [];

  constructor(totalRowsInput: number) {
    this.total_rows_input = totalRowsInput;
  }

  add(
    memberId: string,
    column: string,
    category: string,
    action: string,
    rawValue: string,
    cleanedValue: string,
    details: string,
  ): void {
    this.events.push({
      member_id: memberId,
      column,
      category,
      action,
      raw_value: rawValue,
      cleaned_value: cleanedValue,
      details,
    });
  }

  reject(memberId: string, reason: string, rawRow: Record<string, unknown>): void {
    this.rejected_records.push({ member_id: memberId, reason, raw_row: { ...rawRow } });
    this.add(memberId, '__row__', 'rejected_record', 'reject', String(rawRow.dob ?? ''), '', reason);
  }

  summary(): Record<string, unknown> {
    const byCategory: Record<string, number> = {};
    const byColumn: Record<string, number> = {};
    for (const ev of this.events) {
      byCategory[ev.category] = (byCategory[ev.category] ?? 0) + 1;
      byColumn[ev.column] = (byColumn[ev.column] ?? 0) + 1;
    }
    return {
      total_rows_input: this.total_rows_input,
      total_rows_output: this.total_rows_output,
      rejected_records_count: this.rejected_records.length,
      total_audit_events: this.events.length,
      events_by_category: byCategory,
      events_by_column: byColumn,
    };
  }
}

export function parseIsoDate(
  raw: string,
  memberId: string,
  column: string,
  audit: CleaningAuditReport,
): string | null {
  const val = (raw ?? '').trim();
  if (!val) return null;
  if (parseIsoEpochDay(val) !== null) {
    return val;
  }
  audit.add(memberId, column, 'invalid_value', 'clear_invalid_date', raw, '', 'Not a valid YYYY-MM-DD date');
  return null;
}

export function parseFloatValue(
  raw: string,
  memberId: string,
  column: string,
  audit: CleaningAuditReport,
  minExclusive = 0.0,
): number | null {
  const val = (raw ?? '').trim();
  if (!val) return null;
  const num = Number(val);
  if (!Number.isFinite(num)) {
    audit.add(memberId, column, 'invalid_value', 'clear_invalid_number', raw, '', 'Non-numeric value');
    return null;
  }
  if (num <= minExclusive) {
    audit.add(
      memberId,
      column,
      'placeholder_unrecorded',
      'clear_non_positive_number',
      raw,
      '',
      `Value <= ${minExclusive} treated as invalid/unrecorded`,
    );
    return null;
  }
  return num;
}

export function normalizeBp(
  raw: string,
  memberId: string,
  column: string,
  audit: CleaningAuditReport,
): ParsedBP | null {
  const val = (raw ?? '').trim();
  if (!val) return null;

  const compact = val.replace(/\s+/g, '');
  if (compact === '0/0' || compact === '00/00') {
    audit.add(
      memberId,
      column,
      'placeholder_unrecorded',
      'clear_bp_placeholder',
      raw,
      '',
      "VIS-1.4 placeholder '0/0' treated as unrecorded",
    );
    return null;
  }

  const m = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(val);
  if (!m) {
    audit.add(memberId, column, 'invalid_value', 'clear_invalid_bp', raw, '', 'Unparseable BP format');
    return null;
  }

  const sysV = Number.parseInt(m[1], 10);
  const diaV = Number.parseInt(m[2], 10);
  if (sysV <= 0 || diaV <= 0) {
    audit.add(
      memberId,
      column,
      'placeholder_unrecorded',
      'clear_zero_bp_component',
      raw,
      '',
      'Zero systolic/diastolic component treated as unrecorded',
    );
    return null;
  }
  if (sysV <= diaV) {
    audit.add(
      memberId,
      column,
      'invalid_value',
      'flag_inverted_bp',
      raw,
      `${sysV}/${diaV}`,
      'Systolic <= diastolic; preserved with flag for inspection',
    );
  }

  const normStr = `${sysV}/${diaV}`;
  if (val !== normStr) {
    audit.add(
      memberId,
      column,
      'normalized',
      'normalize_bp_whitespace',
      raw,
      normStr,
      "Removed whitespace around '/'",
    );
  }
  return { systolic: sysV, diastolic: diaV, normalized_str: normStr };
}

export function normalizeVaccineCode(
  rawCode: string,
  canonicalMap: Record<string, string> = CANONICAL_VACCINE_MAP,
): [string, boolean] {
  const key = alnumKey(rawCode);
  if (key in canonicalMap) {
    return [canonicalMap[key], true];
  }
  return [rawCode.trim(), false];
}

export function cleanDatedCodeEntries(
  entries: Iterable<DatedCodeEntry>,
  memberId: string,
  column: string,
  canonicalMap: Record<string, string>,
  audit: CleaningAuditReport,
): [Record<string, string | null>, string[]] {
  const cleaned: Record<string, string | null> = {};
  const unknownCodes: string[] = [];

  for (const entry of entries) {
    const [canon, known] = normalizeVaccineCode(entry.raw_code, canonicalMap);
    if (!known) {
      audit.add(
        memberId,
        column,
        'unknown_code',
        'preserve_unknown_code',
        entry.raw_token,
        canon,
        'Code not present in protocol canonical list; preserved as unmapped',
      );
      unknownCodes.push(entry.raw_token);
      continue;
    }

    if (entry.raw_code !== canon) {
      audit.add(
        memberId,
        column,
        'normalized',
        'normalize_code',
        entry.raw_code,
        canon,
        `Normalized ${column} spelling to canonical protocol code`,
      );
    }

    const parsedDt = entry.date_str ? parseIsoDate(entry.date_str, memberId, column, audit) : null;
    if (!entry.date_str) {
      audit.add(
        memberId,
        column,
        'invalid_value',
        'missing_dose_date',
        entry.raw_token,
        canon,
        "Dose entry has no ':YYYY-MM-DD' date; kept code with date=None",
      );
    }

    if (!(canon in cleaned)) {
      cleaned[canon] = parsedDt;
    } else {
      const prevDt = cleaned[canon];
      let chosen: string | null;
      if (prevDt === null && parsedDt !== null) {
        chosen = parsedDt;
      } else if (prevDt !== null && parsedDt !== null) {
        chosen = prevDt <= parsedDt ? prevDt : parsedDt;
      } else {
        chosen = prevDt;
      }
      cleaned[canon] = chosen;
      audit.add(
        memberId,
        column,
        'deduplicated',
        'keep_earliest_date',
        `${canon}:${prevDt} | ${entry.raw_token}`,
        `${canon}:${chosen}`,
        'VIS-1.4 duplicate entry collapsed to earliest date',
      );
    }
  }

  return [cleaned, unknownCodes];
}

export function cleanFlag(
  raw: string,
  allowed: Set<string>,
  memberId: string,
  column: string,
  audit: CleaningAuditReport,
): string {
  const val = (raw ?? '').trim().toUpperCase();
  if (!val) return '';
  if (allowed.has(val)) {
    if (val !== raw) {
      audit.add(memberId, column, 'normalized', 'uppercase_flag', raw, val, 'Trimmed/uppercased flag');
    }
    return val;
  }
  audit.add(
    memberId,
    column,
    'invalid_value',
    'clear_unexpected_flag',
    raw,
    '',
    `Expected one of ${JSON.stringify(Array.from(allowed).sort())}`,
  );
  return '';
}

export interface CleanedRegisterRow extends RawRegisterRow {
  dob_date: string;
  lmp_date_parsed: string | null;
  edd_date_parsed: string | null;
  last_muac_date_parsed: string | null;
  last_bp_check_date_parsed: string | null;
  last_sugar_check_date_parsed: string | null;
  last_anc_bp_parsed: ParsedBP | null;
  last_bp_reading_parsed: ParsedBP | null;
  last_hb_gdl_clean: number | null;
  birth_weight_kg_clean: number | null;
  last_muac_cm_clean: number | null;
  last_rbs_mg_dl_clean: number | null;
  pregnant_clean: string;
  td_booster_eligible_clean: string;
  bilateral_pitting_oedema_clean: string;
  ncd_condition_clean: string;
  place_of_delivery_clean: string;
  anc_visit_dates_clean: string[];
  hbnc_visits_done_clean: number[];
  td_doses_clean: Record<string, string | null>;
  td_doses_unknown: string[];
  child_vaccines_clean: Record<string, string | null>;
  child_vaccines_unknown: string[];
}

export function cleanRegister(
  registerRows: RawRegisterRow[],
  canonicalVaccines?: Iterable<string>,
): { cleanedRows: CleanedRegisterRow[]; audit: CleaningAuditReport } {
  const audit = new CleaningAuditReport(registerRows.length);
  const vaxMap = canonicalVaccines
    ? Object.fromEntries(Array.from(canonicalVaccines).map((c) => [alnumKey(c), c]))
    : CANONICAL_VACCINE_MAP;

  const seenMemberIds = new Set<string>();
  const cleanedRows: CleanedRegisterRow[] = [];

  for (const row of registerRows) {
    const mid = String(row.member_id ?? '').trim();
    if (!mid) {
      audit.reject('<MISSING_ID>', 'Missing member_id', row);
      continue;
    }
    if (seenMemberIds.has(mid)) {
      audit.reject(mid, 'Duplicate member_id in register', row);
      continue;
    }
    seenMemberIds.add(mid);

    const dobVal = parseIsoDate(row.dob, mid, 'dob', audit);
    if (dobVal === null) {
      audit.reject(mid, 'Missing or invalid dob (cannot determine age)', row);
      continue;
    }

    const ncdVal = String(row.ncd_condition ?? '').trim().toUpperCase();
    if (ncdVal && ncdVal !== 'HTN' && ncdVal !== 'DM' && ncdVal !== 'HTN+DM') {
      audit.add(mid, 'ncd_condition', 'invalid_value', 'flag_unexpected_ncd', row.ncd_condition, ncdVal, 'Unexpected NCD value');
    }

    const podVal = String(row.place_of_delivery ?? '').trim().toLowerCase();
    if (podVal && podVal !== 'institution' && podVal !== 'home') {
      audit.add(mid, 'place_of_delivery', 'invalid_value', 'flag_unexpected_pod', row.place_of_delivery, podVal, 'Unexpected place_of_delivery');
    }

    const ancParsedSet = new Set<string>();
    for (const dtStr of row.anc_visit_date_list) {
      const dObj = parseIsoDate(dtStr, mid, 'anc_visit_dates', audit);
      if (dObj !== null) {
        if (ancParsedSet.has(dObj)) {
          audit.add(mid, 'anc_visit_dates', 'deduplicated', 'dedup_anc_date', dtStr, dtStr, 'Duplicate ANC visit date');
        } else {
          ancParsedSet.add(dObj);
        }
      }
    }
    const ancDatesClean = Array.from(ancParsedSet).sort();

    const hbncSet = new Set<number>();
    for (const dayStr of row.hbnc_visit_list) {
      if (!/^-?\d+$/.test(dayStr.trim())) {
        audit.add(mid, 'hbnc_visits_done', 'invalid_value', 'drop_non_int_hbnc_day', dayStr, '', 'Non-integer HBNC day');
        continue;
      }
      const dayInt = Number.parseInt(dayStr.trim(), 10);
      if (!hbncSet.has(dayInt)) {
        hbncSet.add(dayInt);
      } else {
        audit.add(mid, 'hbnc_visits_done', 'deduplicated', 'dedup_hbnc_day', dayStr, dayStr, 'Duplicate HBNC day');
      }
    }
    const hbncDaysClean = Array.from(hbncSet).sort((a, b) => a - b);

    const [tdDict, tdUnknown] = cleanDatedCodeEntries(row.td_dose_entries, mid, 'td_doses', CANONICAL_TD_MAP, audit);
    const [vaxDict, vaxUnknown] = cleanDatedCodeEntries(row.child_vaccine_entries, mid, 'child_vaccines', vaxMap, audit);

    cleanedRows.push({
      ...row,
      member_id: mid,
      dob_date: dobVal,
      lmp_date_parsed: parseIsoDate(row.lmp_date, mid, 'lmp_date', audit),
      edd_date_parsed: parseIsoDate(row.edd, mid, 'edd', audit),
      last_muac_date_parsed: parseIsoDate(row.last_muac_date, mid, 'last_muac_date', audit),
      last_bp_check_date_parsed: parseIsoDate(row.last_bp_check_date, mid, 'last_bp_check_date', audit),
      last_sugar_check_date_parsed: parseIsoDate(row.last_sugar_check_date, mid, 'last_sugar_check_date', audit),
      last_anc_bp_parsed: normalizeBp(row.last_anc_bp, mid, 'last_anc_bp', audit),
      last_bp_reading_parsed: normalizeBp(row.last_bp_reading, mid, 'last_bp_reading', audit),
      last_hb_gdl_clean: parseFloatValue(row.last_hb_gdl, mid, 'last_hb_gdl', audit),
      birth_weight_kg_clean: parseFloatValue(row.birth_weight_kg, mid, 'birth_weight_kg', audit),
      last_muac_cm_clean: parseFloatValue(row.last_muac_cm, mid, 'last_muac_cm', audit),
      last_rbs_mg_dl_clean: parseFloatValue(row.last_rbs_mg_dl, mid, 'last_rbs_mg_dl', audit),
      pregnant_clean: cleanFlag(row.pregnant, new Set(['Y', 'N']), mid, 'pregnant', audit),
      td_booster_eligible_clean: cleanFlag(row.td_booster_eligible, new Set(['Y', 'N']), mid, 'td_booster_eligible', audit),
      bilateral_pitting_oedema_clean: cleanFlag(row.bilateral_pitting_oedema, new Set(['Y', 'N']), mid, 'bilateral_pitting_oedema', audit),
      ncd_condition_clean: ncdVal,
      place_of_delivery_clean: podVal,
      anc_visit_dates_clean: ancDatesClean,
      hbnc_visits_done_clean: hbncDaysClean,
      td_doses_clean: tdDict,
      td_doses_unknown: tdUnknown,
      child_vaccines_clean: vaxDict,
      child_vaccines_unknown: vaxUnknown,
    });
  }

  audit.total_rows_output = cleanedRows.length;
  return { cleanedRows, audit };
}
