/**
 * Dataset loading, CSV parsing, and multi-value cell helpers
 * mirroring FULL_CODE/data_engine/loader.py.
 */

export const REQUIRED_REGISTER_COLUMNS = [
  'member_id',
  'household_id',
  'village',
  'asha_id',
  'name',
  'relation',
  'sex',
  'dob',
  'pregnant',
  'lmp_date',
  'edd',
  'anc_visit_dates',
  'last_anc_bp',
  'last_hb_gdl',
  'td_booster_eligible',
  'td_doses',
  'place_of_delivery',
  'birth_weight_kg',
  'hbnc_visits_done',
  'child_vaccines',
  'last_muac_cm',
  'last_muac_date',
  'bilateral_pitting_oedema',
  'ncd_condition',
  'last_bp_check_date',
  'last_bp_reading',
  'last_sugar_check_date',
  'last_rbs_mg_dl',
] as const;

export const REQUIRED_HOUSEHOLD_COLUMNS = [
  'household_id',
  'village',
  'asha_id',
  'house_no',
  'head_member_id',
  'head_name',
  'members_count',
] as const;

export const REQUIRED_ASHA_COLUMNS = ['asha_id', 'asha_name', 'villages'] as const;

export interface DatedCodeEntry {
  raw_code: string;
  date_str: string;
  raw_token: string;
}

export interface RawAshaRow {
  asha_id: string;
  asha_name: string;
  villages: string;
  village_list: string[];
}

export interface RawHouseholdRow {
  household_id: string;
  village: string;
  asha_id: string;
  house_no: string;
  head_member_id: string;
  head_name: string;
  members_count: string;
}

export interface RawRegisterRow {
  member_id: string;
  household_id: string;
  village: string;
  asha_id: string;
  name: string;
  relation: string;
  sex: string;
  dob: string;
  pregnant: string;
  lmp_date: string;
  edd: string;
  anc_visit_dates: string;
  last_anc_bp: string;
  last_hb_gdl: string;
  td_booster_eligible: string;
  td_doses: string;
  place_of_delivery: string;
  birth_weight_kg: string;
  hbnc_visits_done: string;
  child_vaccines: string;
  last_muac_cm: string;
  last_muac_date: string;
  bilateral_pitting_oedema: string;
  ncd_condition: string;
  last_bp_check_date: string;
  last_bp_reading: string;
  last_sugar_check_date: string;
  last_rbs_mg_dl: string;
  anc_visit_date_list: string[];
  hbnc_visit_list: string[];
  td_dose_entries: DatedCodeEntry[];
  child_vaccine_entries: DatedCodeEntry[];
  [key: string]: unknown;
}

export function parseSemicolonList(value: string): string[] {
  if (!value) return [];
  return String(value)
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function parseDatedCodeList(value: string): DatedCodeEntry[] {
  const entries: DatedCodeEntry[] = [];
  for (const token of parseSemicolonList(value)) {
    const colonIdx = token.indexOf(':');
    if (colonIdx !== -1) {
      const code = token.slice(0, colonIdx).trim();
      const dt = token.slice(colonIdx + 1).trim();
      entries.push({ raw_code: code, date_str: dt, raw_token: token });
    } else {
      entries.push({ raw_code: token, date_str: '', raw_token: token });
    }
  }
  return entries;
}

/**
 * Strict RFC-4180 CSV parser preserving all values as strings (no NA coercion),
 * stripping UTF-8 BOM if present.
 */
export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const text = csvText.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (i + 1 < text.length && text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < records.length; r += 1) {
    const rec = records[r];
    if (rec.length === 1 && rec[0] === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = rec[c] ?? '';
    }
    rows.push(obj);
  }
  return { headers, rows };
}

function validateColumns(headers: string[], expected: readonly string[], name: string): void {
  const headerSet = new Set(headers);
  const missing = expected.filter((col) => !headerSet.has(col));
  if (missing.length > 0) {
    throw new Error(`${name} is missing required columns: ${JSON.stringify(missing)}`);
  }
}

export function loadAshasFromCsv(csvText: string): RawAshaRow[] {
  const { headers, rows } = parseCsvText(csvText);
  validateColumns(headers, REQUIRED_ASHA_COLUMNS, 'ashas.csv');
  return rows.map((row) => ({
    asha_id: row.asha_id ?? '',
    asha_name: row.asha_name ?? '',
    villages: row.villages ?? '',
    village_list: parseSemicolonList(row.villages ?? ''),
  }));
}

export function loadHouseholdsFromCsv(csvText: string): RawHouseholdRow[] {
  const { headers, rows } = parseCsvText(csvText);
  validateColumns(headers, REQUIRED_HOUSEHOLD_COLUMNS, 'households.csv');
  return rows.map((row) => ({
    household_id: row.household_id ?? '',
    village: row.village ?? '',
    asha_id: row.asha_id ?? '',
    house_no: row.house_no ?? '',
    head_member_id: row.head_member_id ?? '',
    head_name: row.head_name ?? '',
    members_count: row.members_count ?? '',
  }));
}

export function loadHouseholdRegisterFromCsv(csvText: string): RawRegisterRow[] {
  const { headers, rows } = parseCsvText(csvText);
  validateColumns(headers, REQUIRED_REGISTER_COLUMNS, 'household_register.csv');
  return rows.map((row) => hydrateRawRegisterRow(row));
}

export function hydrateRawRegisterRow(row: Record<string, string>): RawRegisterRow {
  return {
    member_id: row.member_id ?? '',
    household_id: row.household_id ?? '',
    village: row.village ?? '',
    asha_id: row.asha_id ?? '',
    name: row.name ?? '',
    relation: row.relation ?? '',
    sex: row.sex ?? '',
    dob: row.dob ?? '',
    pregnant: row.pregnant ?? '',
    lmp_date: row.lmp_date ?? '',
    edd: row.edd ?? '',
    anc_visit_dates: row.anc_visit_dates ?? '',
    last_anc_bp: row.last_anc_bp ?? '',
    last_hb_gdl: row.last_hb_gdl ?? '',
    td_booster_eligible: row.td_booster_eligible ?? '',
    td_doses: row.td_doses ?? '',
    place_of_delivery: row.place_of_delivery ?? '',
    birth_weight_kg: row.birth_weight_kg ?? '',
    hbnc_visits_done: row.hbnc_visits_done ?? '',
    child_vaccines: row.child_vaccines ?? '',
    last_muac_cm: row.last_muac_cm ?? '',
    last_muac_date: row.last_muac_date ?? '',
    bilateral_pitting_oedema: row.bilateral_pitting_oedema ?? '',
    ncd_condition: row.ncd_condition ?? '',
    last_bp_check_date: row.last_bp_check_date ?? '',
    last_bp_reading: row.last_bp_reading ?? '',
    last_sugar_check_date: row.last_sugar_check_date ?? '',
    last_rbs_mg_dl: row.last_rbs_mg_dl ?? '',
    ...row,
    anc_visit_date_list: parseSemicolonList(row.anc_visit_dates ?? ''),
    hbnc_visit_list: parseSemicolonList(row.hbnc_visits_done ?? ''),
    td_dose_entries: parseDatedCodeList(row.td_doses ?? ''),
    child_vaccine_entries: parseDatedCodeList(row.child_vaccines ?? ''),
  };
}
