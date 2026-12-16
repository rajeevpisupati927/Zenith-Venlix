/**
 * Machine-readable parser and strict validator for 09_VIS_daily_visit_list_rules.md
 * mirroring FULL_CODE/data_engine/vis_parser.py.
 */

import { parseIsoEpochDay, TODAY_ISO } from './config';

export const REQUIRED_SECTIONS = [
  'VIS-1.1',
  'VIS-1.2',
  'VIS-1.3',
  'VIS-1.4',
  'VIS-2.1',
  'VIS-2.2',
  'VIS-2.3',
  'VIS-3.1',
  'VIS-4.1',
  'VIS-5.1',
  'VIS-5.2',
  'VIS-5.3',
  'VIS-6.1',
  'VIS-6.2',
] as const;

export const EXPECTED_COUNTING_PARAMS = [
  'upcoming_horizon_days',
  'grace_days',
  'followup_interval_days',
  'td2_gap_days',
  'vaccine_list_age_to_days',
  'hbnc_age_to_days',
  'muac_age_from_days',
  'muac_age_to_days',
] as const;

export const EXPECTED_HIGH_RISK_THRESHOLDS = [
  'pregnancy_hb_below_gdl',
  'systolic_at_or_above',
  'diastolic_at_or_above',
  'muac_below_cm',
  'newborn_age_max_days',
] as const;

export class VISParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VISParseError';
  }
}

export interface ParserIssue {
  severity: 'ERROR' | 'WARNING';
  section_id: string;
  code: string;
  message: string;
  line_number?: number;
}

export interface MarkdownTable {
  section_id: string;
  headers: string[];
  rows: string[][];
  start_line: number;
  end_line: number;
}

export interface VISSection {
  section_id: string;
  group_id: string;
  group_title: string;
  title: string;
  is_block_rule: boolean;
  start_line: number;
  end_line: number;
  raw_text: string;
  tables: MarkdownTable[];
}

export interface ANCRule {
  rule_id: string;
  item: string;
  sequence_number: number;
  opens_days_since_lmp: number;
  closes_days_since_lmp: number;
  status_within_window: string;
  overdue_condition: string;
  source_section: string;
  clinical_source: string;
}

export interface VaccineRule {
  rule_id: string;
  item: string;
  due_from_age_days: number;
  not_after_age_days: number | null;
  not_after_age_raw: string;
  previous_dose: string | null;
  min_gap_days: number | null;
  source_section: string;
  clinical_source: string;
}

export interface HBNCSchedule {
  rule_id: string;
  place_of_delivery: string;
  visit_days: number[];
  item_code_template: string;
  max_items_per_baby: number;
  source_section: string;
  clinical_source: string;
}

export interface PriorityTier {
  priority: number;
  applies_to_statuses: string[];
  requires_high_risk: boolean | null;
  description: string;
  source_section: string;
}

export interface VISProtocolSpec {
  source_file: string;
  document_title: string;
  reference_date: string;
  due_this_week_start: string | null;
  due_this_week_end: string | null;
  counting_conventions: Record<string, number>;
  anc_rules: ANCRule[];
  td_rules: Record<string, unknown>;
  hrp_rule: Record<string, unknown>;
  vaccine_rules: VaccineRule[];
  vaccine_exceptions: Record<string, unknown>;
  hbnc_schedules: Record<string, HBNCSchedule>;
  high_risk_thresholds: Record<string, number>;
  high_risk_criteria: Array<Record<string, unknown>>;
  muac_rule: Record<string, unknown>;
  ncd_rules: Record<string, unknown>;
  priority_tiers: PriorityTier[];
  output_schema: Record<string, unknown>;
  sources: string[];
  sections: Record<string, VISSection>;
  issues: ParserIssue[];
  is_valid: boolean;
}

const GROUP_RE = /^##\s+(VIS-\d+)\s+(.+?)\s*$/;
const LEAF_RE = /^###\s+(VIS-\d+\.\d+)\s+(.+?)\s*$/;
const SOURCES_RE = /^##\s+Sources\s*$/i;
const ISO_DATE_GLOBAL_RE = /\b(\d{4}-\d{2}-\d{2})\b/g;

function extractTablesFromLines(
  sectionId: string,
  linesWithNums: Array<[number, string]>,
): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let i = 0;
  while (i < linesWithNums.length) {
    const [, text] = linesWithNums[i];
    const stripped = text.trim();
    if (stripped.startsWith('|') && stripped.endsWith('|')) {
      const block: Array<[number, string]> = [];
      while (i < linesWithNums.length && linesWithNums[i][1].trim().startsWith('|')) {
        block.push(linesWithNums[i]);
        i += 1;
      }
      if (block.length >= 2) {
        const headerCells = block[0][1]
          .trim()
          .replace(/^\|+|\|+$/g, '')
          .split('|')
          .map((c) => c.trim());
        const sepCells = block[1][1]
          .trim()
          .replace(/^\|+|\|+$/g, '')
          .split('|')
          .map((c) => c.trim());
        const isSep = sepCells.every((c) => c.length > 0 && /^[-: ]+$/.test(c));
        const startRowIdx = isSep ? 2 : 1;
        const dataRows: string[][] = [];
        for (let r = startRowIdx; r < block.length; r += 1) {
          const cells = block[r][1]
            .trim()
            .replace(/^\|+|\|+$/g, '')
            .split('|')
            .map((c) => c.trim());
          dataRows.push(cells);
        }
        tables.push({
          section_id: sectionId,
          headers: headerCells,
          rows: dataRows,
          start_line: block[0][0],
          end_line: block[block.length - 1][0],
        });
      }
      continue;
    }
    i += 1;
  }
  return tables;
}

function parseIntStrict(
  val: string,
  sectionId: string,
  fieldName: string,
  issues: ParserIssue[],
  lineNo: number,
): number | null {
  const s = val.trim();
  if (!/^-?\d+$/.test(s)) {
    issues.push({
      severity: 'ERROR',
      section_id: sectionId,
      code: 'INVALID_INTEGER',
      message: `Field ${fieldName} is not an integer: ${val}`,
      line_number: lineNo,
    });
    return null;
  }
  return Number.parseInt(s, 10);
}

function parseFloatOrInt(
  val: string,
  sectionId: string,
  fieldName: string,
  issues: ParserIssue[],
  lineNo: number,
): number | null {
  const s = val.trim();
  const num = Number(s);
  if (!s || !Number.isFinite(num)) {
    issues.push({
      severity: 'ERROR',
      section_id: sectionId,
      code: 'INVALID_NUMBER',
      message: `Field ${fieldName} is not numeric: ${val}`,
      line_number: lineNo,
    });
    return null;
  }
  return num;
}

function validateIsoDate(
  val: string,
  sectionId: string,
  fieldName: string,
  issues: ParserIssue[],
  lineNo?: number,
): string | null {
  if (parseIsoEpochDay(val) !== null) {
    return val;
  }
  issues.push({
    severity: 'ERROR',
    section_id: sectionId,
    code: 'INVALID_DATE',
    message: `Invalid ISO date for ${fieldName}: ${val}`,
    line_number: lineNo,
  });
  return null;
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, idx) => v === b[idx]);
}

export function parseVisMarkdown(
  text: string,
  sourceName = '09_VIS_daily_visit_list_rules.md',
  strict = true,
): VISProtocolSpec {
  const issues: ParserIssue[] = [];
  const lines = text.split(/\r?\n/);

  let docTitle = '';
  for (const line of lines) {
    if (line.startsWith('# ')) {
      docTitle = line.slice(2).trim();
      break;
    }
  }
  if (!docTitle) {
    issues.push({
      severity: 'ERROR',
      section_id: 'DOCUMENT',
      code: 'MISSING_TITLE',
      message: "Missing top-level '# ...' document title",
      line_number: 1,
    });
  }

  const sections: Record<string, VISSection> = {};
  const sources: string[] = [];
  let groupId = '';
  let groupTitle = '';
  let curMeta: {
    section_id: string;
    group_id: string;
    group_title: string;
    title: string;
    start_line: number;
  } | null = null;
  let curLines: Array<[number, string]> = [];
  let inSources = false;

  const flushCurrent = (): void => {
    if (!curMeta) return;
    const sid = curMeta.section_id;
    if (sid in sections) {
      issues.push({
        severity: 'ERROR',
        section_id: sid,
        code: 'DUPLICATE_SECTION_ID',
        message: `Duplicate leaf section ID ${sid}`,
        line_number: curMeta.start_line,
      });
      curMeta = null;
      curLines = [];
      return;
    }
    const endLine = curLines.length > 0 ? curLines[curLines.length - 1][0] : curMeta.start_line;
    const rawText = curLines.map(([, t]) => t).join('\n').trim();
    const tables = extractTablesFromLines(sid, curLines);
    sections[sid] = {
      section_id: sid,
      group_id: curMeta.group_id,
      group_title: curMeta.group_title,
      title: curMeta.title,
      is_block_rule: curMeta.title.toLowerCase().includes('[block rule]'),
      start_line: curMeta.start_line,
      end_line: endLine,
      raw_text: rawText,
      tables,
    };
    curMeta = null;
    curLines = [];
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNo = idx + 1;
    const line = lines[idx];
    if (SOURCES_RE.test(line)) {
      flushCurrent();
      inSources = true;
      continue;
    }
    const gm = GROUP_RE.exec(line);
    if (gm) {
      inSources = false;
      flushCurrent();
      groupId = gm[1];
      groupTitle = gm[2].trim();
      continue;
    }
    const lm = LEAF_RE.exec(line);
    if (lm) {
      inSources = false;
      flushCurrent();
      curMeta = {
        section_id: lm[1],
        group_id: groupId,
        group_title: groupTitle,
        title: lm[2].trim(),
        start_line: lineNo,
      };
      continue;
    }
    if (inSources) {
      const stripped = line.trim();
      if (stripped.startsWith('-')) {
        sources.push(stripped.replace(/^-+/, '').trim());
      }
      continue;
    }
    if (curMeta !== null) {
      curLines.push([lineNo, line]);
    }
  }
  flushCurrent();

  for (const reqSid of REQUIRED_SECTIONS) {
    if (!(reqSid in sections)) {
      issues.push({
        severity: 'ERROR',
        section_id: reqSid,
        code: 'MISSING_SECTION',
        message: `Required section ${reqSid} not found`,
      });
    }
  }

  if (sources.length === 0) {
    issues.push({
      severity: 'WARNING',
      section_id: 'Sources',
      code: 'MISSING_SOURCES',
      message: "No '## Sources' entries found",
    });
  }

  let refDate = '';
  if ('VIS-1.1' in sections) {
    const mDates = sections['VIS-1.1'].raw_text.match(ISO_DATE_GLOBAL_RE) ?? [];
    if (mDates.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-1.1',
        code: 'MISSING_REFERENCE_DATE',
        message: 'No YYYY-MM-DD date in VIS-1.1',
      });
    } else {
      const validDt = validateIsoDate(
        mDates[0] ?? '',
        'VIS-1.1',
        'reference_date',
        issues,
        sections['VIS-1.1'].start_line,
      );
      if (validDt) {
        refDate = validDt;
        if (refDate !== TODAY_ISO) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-1.1',
            code: 'REFERENCE_DATE_MISMATCH',
            message: `VIS-1.1 reference date ${refDate} != fixed TODAY ${TODAY_ISO}`,
            line_number: sections['VIS-1.1'].start_line,
          });
        }
      }
    }
  }

  let weekStart: string | null = null;
  let weekEnd: string | null = null;
  if ('VIS-1.2' in sections) {
    const wDates = sections['VIS-1.2'].raw_text.match(ISO_DATE_GLOBAL_RE) ?? [];
    if (wDates.length >= 2) {
      weekStart = validateIsoDate(
        wDates[0] ?? '',
        'VIS-1.2',
        'due_this_week_start',
        issues,
        sections['VIS-1.2'].start_line,
      );
      weekEnd = validateIsoDate(
        wDates[1] ?? '',
        'VIS-1.2',
        'due_this_week_end',
        issues,
        sections['VIS-1.2'].start_line,
      );
    } else {
      issues.push({
        severity: 'WARNING',
        section_id: 'VIS-1.2',
        code: 'MISSING_WEEK_RANGE',
        message: 'Expected 2 dates in VIS-1.2 due_this_week',
      });
    }
  }

  const countingConventions: Record<string, number> = {};
  if ('VIS-1.3' in sections) {
    const sec = sections['VIS-1.3'];
    if (sec.tables.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-1.3',
        code: 'MISSING_TABLE',
        message: 'Expected Parameter | Value table in VIS-1.3',
      });
    } else {
      const tbl = sec.tables[0];
      if (!arraysEqual(tbl.headers, ['Parameter', 'Value'])) {
        issues.push({
          severity: 'ERROR',
          section_id: 'VIS-1.3',
          code: 'UNEXPECTED_HEADERS',
          message: `Unexpected headers ${JSON.stringify(tbl.headers)}`,
          line_number: tbl.start_line,
        });
      }
      const expectedParamSet = new Set<string>(EXPECTED_COUNTING_PARAMS);
      tbl.rows.forEach((row, rowIdx) => {
        const lineNo = tbl.start_line + 2 + rowIdx;
        if (row.length !== 2 || !row[0] || !row[1]) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-1.3',
            code: 'MISSING_CELL',
            message: `Incomplete row ${JSON.stringify(row)}`,
            line_number: lineNo,
          });
          return;
        }
        const [param, rawVal] = row;
        if (param in countingConventions) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-1.3',
            code: 'DUPLICATE_RULE_ID',
            message: `Duplicate parameter ${param}`,
            line_number: lineNo,
          });
          return;
        }
        if (!expectedParamSet.has(param)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-1.3',
            code: 'UNSUPPORTED_PARAMETER',
            message: `Unsupported parameter ${param}`,
            line_number: lineNo,
          });
          return;
        }
        const iv = parseIntStrict(rawVal, 'VIS-1.3', param, issues, lineNo);
        if (iv !== null) {
          if (iv < 0) {
            issues.push({
              severity: 'ERROR',
              section_id: 'VIS-1.3',
              code: 'NEGATIVE_VALUE',
              message: `${param} cannot be negative: ${iv}`,
              line_number: lineNo,
            });
          } else {
            countingConventions[param] = iv;
          }
        }
      });
      for (const expP of EXPECTED_COUNTING_PARAMS) {
        if (!(expP in countingConventions)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-1.3',
            code: 'MISSING_PARAMETER',
            message: `Missing parameter ${expP}`,
            line_number: tbl.start_line,
          });
        }
      }
    }
  }

  const ancRules: ANCRule[] = [];
  if ('VIS-2.1' in sections) {
    const sec = sections['VIS-2.1'];
    if (sec.tables.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-2.1',
        code: 'MISSING_TABLE',
        message: 'Expected ANC windows table in VIS-2.1',
      });
    } else {
      const tbl = sec.tables[0];
      const expectedHdr = ['Item', 'Opens (days since LMP)', 'Closes (days since LMP)'];
      if (!arraysEqual(tbl.headers, expectedHdr)) {
        issues.push({
          severity: 'ERROR',
          section_id: 'VIS-2.1',
          code: 'UNEXPECTED_HEADERS',
          message: `Unexpected headers ${JSON.stringify(tbl.headers)}`,
          line_number: tbl.start_line,
        });
      }
      const seenAnc = new Set<string>();
      tbl.rows.forEach((row, rowIdx) => {
        const lineNo = tbl.start_line + 2 + rowIdx;
        if (row.length !== 3 || row.some((c) => !c)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-2.1',
            code: 'MISSING_CELL',
            message: `Incomplete row ${JSON.stringify(row)}`,
            line_number: lineNo,
          });
          return;
        }
        const [item, opensRaw, closesRaw] = row;
        if (seenAnc.has(item)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-2.1',
            code: 'DUPLICATE_RULE_ID',
            message: `Duplicate ANC item ${item}`,
            line_number: lineNo,
          });
          return;
        }
        const mSeq = /^ANC-(\d+)$/.exec(item);
        if (!mSeq) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-2.1',
            code: 'UNSUPPORTED_ITEM_CODE',
            message: `Unsupported ANC code ${item}`,
            line_number: lineNo,
          });
          return;
        }
        seenAnc.add(item);
        const opensD = parseIntStrict(opensRaw, 'VIS-2.1', `${item}.opens`, issues, lineNo);
        const closesD = parseIntStrict(closesRaw, 'VIS-2.1', `${item}.closes`, issues, lineNo);
        if (opensD !== null && closesD !== null) {
          if (opensD < 0 || closesD < opensD) {
            issues.push({
              severity: 'ERROR',
              section_id: 'VIS-2.1',
              code: 'INVALID_WINDOW',
              message: `${item}: opens=${opensD}, closes=${closesD}`,
              line_number: lineNo,
            });
          } else {
            ancRules.push({
              rule_id: `VIS-2.1:${item}`,
              item,
              sequence_number: Number.parseInt(mSeq[1], 10),
              opens_days_since_lmp: opensD,
              closes_days_since_lmp: closesD,
              status_within_window: 'due_today',
              overdue_condition: 'today > lmp_date + closes_days_since_lmp',
              source_section: 'VIS-2.1',
              clinical_source: 'ANC-1.2',
            });
          }
        }
      });
    }
  }

  const vaccineRules: VaccineRule[] = [];
  if ('VIS-3.1' in sections) {
    const sec = sections['VIS-3.1'];
    if (sec.tables.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-3.1',
        code: 'MISSING_TABLE',
        message: 'Expected Vaccine schedule table in VIS-3.1',
      });
    } else {
      const tbl = sec.tables[0];
      const expectedHdr = [
        'Item',
        'Due from age (days)',
        'Not after age (days)',
        'Previous dose needed',
        'Minimum gap after previous dose (days)',
      ];
      if (!arraysEqual(tbl.headers, expectedHdr)) {
        issues.push({
          severity: 'ERROR',
          section_id: 'VIS-3.1',
          code: 'UNEXPECTED_HEADERS',
          message: `Unexpected headers ${JSON.stringify(tbl.headers)}`,
          line_number: tbl.start_line,
        });
      }
      const seenVax = new Set<string>();
      const defaultMaxAge = countingConventions.vaccine_list_age_to_days ?? 2554;
      tbl.rows.forEach((row, rowIdx) => {
        const lineNo = tbl.start_line + 2 + rowIdx;
        if (row.length !== 5 || row.some((c) => !c)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'MISSING_CELL',
            message: `Incomplete vaccine row ${JSON.stringify(row)}`,
            line_number: lineNo,
          });
          return;
        }
        const [item, dueRaw, notAfterRaw, prevRaw, gapRaw] = row;
        if (seenVax.has(item)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'DUPLICATE_RULE_ID',
            message: `Duplicate vaccine item ${item}`,
            line_number: lineNo,
          });
          return;
        }
        seenVax.add(item);
        const dueD = parseIntStrict(dueRaw, 'VIS-3.1', `${item}.due_from_age`, issues, lineNo);
        const notAfterD =
          notAfterRaw === '-'
            ? defaultMaxAge
            : parseIntStrict(notAfterRaw, 'VIS-3.1', `${item}.not_after_age`, issues, lineNo);
        const prevDose = prevRaw === '-' ? null : prevRaw;
        const minGap = gapRaw === '-' ? null : parseIntStrict(gapRaw, 'VIS-3.1', `${item}.min_gap`, issues, lineNo);

        if (dueD !== null && dueD < 0) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'NEGATIVE_VALUE',
            message: `${item} due_from_age < 0`,
            line_number: lineNo,
          });
        }
        if (dueD !== null && notAfterD !== null && notAfterD < dueD) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'INVALID_AGE_RANGE',
            message: `${item}: not_after (${notAfterD}) < due_from (${dueD})`,
            line_number: lineNo,
          });
        }
        if (minGap !== null && minGap < 0) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'NEGATIVE_VALUE',
            message: `${item} min_gap < 0`,
            line_number: lineNo,
          });
        }

        if (dueD !== null && (notAfterD !== null || notAfterRaw === '-')) {
          vaccineRules.push({
            rule_id: `VIS-3.1:${item}`,
            item,
            due_from_age_days: dueD,
            not_after_age_days: notAfterD,
            not_after_age_raw: notAfterRaw,
            previous_dose: prevDose,
            min_gap_days: minGap,
            source_section: 'VIS-3.1',
            clinical_source: 'IMM-2',
          });
        }
      });

      const definedVax = new Set(vaccineRules.map((v) => v.item));
      for (const v of vaccineRules) {
        if (v.previous_dose && !definedVax.has(v.previous_dose)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-3.1',
            code: 'DANGLING_PREVIOUS_DOSE',
            message: `${v.item} requires unknown previous dose ${v.previous_dose}`,
            line_number: tbl.start_line,
          });
        }
      }
    }
  }

  const hbncSchedules: Record<string, HBNCSchedule> = {};
  if ('VIS-4.1' in sections) {
    const sec = sections['VIS-4.1'];
    if (sec.tables.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-4.1',
        code: 'MISSING_TABLE',
        message: 'Expected HBNC schedule table in VIS-4.1',
      });
    } else {
      const tbl = sec.tables[0];
      if (!arraysEqual(tbl.headers, ['Place of delivery', 'Visit days'])) {
        issues.push({
          severity: 'ERROR',
          section_id: 'VIS-4.1',
          code: 'UNEXPECTED_HEADERS',
          message: `Unexpected headers ${JSON.stringify(tbl.headers)}`,
          line_number: tbl.start_line,
        });
      }
      tbl.rows.forEach((row, rowIdx) => {
        const lineNo = tbl.start_line + 2 + rowIdx;
        if (row.length !== 2 || !row[0] || !row[1]) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-4.1',
            code: 'MISSING_CELL',
            message: `Incomplete HBNC row ${JSON.stringify(row)}`,
            line_number: lineNo,
          });
          return;
        }
        const pod = row[0].trim().toLowerCase();
        if (pod !== 'institution' && pod !== 'home') {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-4.1',
            code: 'UNSUPPORTED_VALUE',
            message: `Unsupported place_of_delivery ${row[0]}`,
            line_number: lineNo,
          });
          return;
        }
        if (pod in hbncSchedules) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-4.1',
            code: 'DUPLICATE_RULE_ID',
            message: `Duplicate HBNC place ${pod}`,
            line_number: lineNo,
          });
          return;
        }
        const days: number[] = [];
        let badDay = false;
        for (const tok of row[1].split(',')) {
          const dInt = parseIntStrict(tok, 'VIS-4.1', `${pod}.visit_days`, issues, lineNo);
          if (dInt === null || dInt <= 0) {
            badDay = true;
            if (dInt !== null && dInt <= 0) {
              issues.push({
                severity: 'ERROR',
                section_id: 'VIS-4.1',
                code: 'INVALID_DAY',
                message: `HBNC day must be >= 1: ${dInt}`,
                line_number: lineNo,
              });
            }
          } else {
            days.push(dInt);
          }
        }
        if (!badDay) {
          const sortedUnique = Array.from(new Set(days)).sort((a, b) => a - b);
          if (days.length !== sortedUnique.length || days.some((v, idx) => v !== sortedUnique[idx])) {
            issues.push({
              severity: 'ERROR',
              section_id: 'VIS-4.1',
              code: 'UNSORTED_OR_DUP_DAYS',
              message: `HBNC days invalid: ${JSON.stringify(days)}`,
              line_number: lineNo,
            });
          } else {
            hbncSchedules[pod] = {
              rule_id: `VIS-4.1:${pod}`,
              place_of_delivery: pod,
              visit_days: days,
              item_code_template: 'HBNC-D{day}',
              max_items_per_baby: 1,
              source_section: 'VIS-4.1',
              clinical_source: 'HBNC-1.1',
            };
          }
        }
      });
    }
  }

  const highRiskThresholds: Record<string, number> = {};
  if ('VIS-5.1' in sections) {
    const sec = sections['VIS-5.1'];
    if (sec.tables.length === 0) {
      issues.push({
        severity: 'ERROR',
        section_id: 'VIS-5.1',
        code: 'MISSING_TABLE',
        message: 'Expected Threshold | Value table in VIS-5.1',
      });
    } else {
      const tbl = sec.tables[0];
      if (!arraysEqual(tbl.headers, ['Threshold', 'Value'])) {
        issues.push({
          severity: 'ERROR',
          section_id: 'VIS-5.1',
          code: 'UNEXPECTED_HEADERS',
          message: `Unexpected headers ${JSON.stringify(tbl.headers)}`,
          line_number: tbl.start_line,
        });
      }
      const expectedThresholdSet = new Set<string>(EXPECTED_HIGH_RISK_THRESHOLDS);
      tbl.rows.forEach((row, rowIdx) => {
        const lineNo = tbl.start_line + 2 + rowIdx;
        if (row.length !== 2 || !row[0] || !row[1]) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-5.1',
            code: 'MISSING_CELL',
            message: `Incomplete row ${JSON.stringify(row)}`,
            line_number: lineNo,
          });
          return;
        }
        const [k, rawV] = row;
        if (k in highRiskThresholds) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-5.1',
            code: 'DUPLICATE_RULE_ID',
            message: `Duplicate threshold ${k}`,
            line_number: lineNo,
          });
          return;
        }
        if (!expectedThresholdSet.has(k)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-5.1',
            code: 'UNSUPPORTED_THRESHOLD',
            message: `Unsupported threshold ${k}`,
            line_number: lineNo,
          });
          return;
        }
        const numV = parseFloatOrInt(rawV, 'VIS-5.1', k, issues, lineNo);
        if (numV !== null) {
          if (numV <= 0) {
            issues.push({
              severity: 'ERROR',
              section_id: 'VIS-5.1',
              code: 'NON_POSITIVE_THRESHOLD',
              message: `${k} must be > 0`,
              line_number: lineNo,
            });
          } else {
            highRiskThresholds[k] = numV;
          }
        }
      });
      for (const expT of EXPECTED_HIGH_RISK_THRESHOLDS) {
        if (!(expT in highRiskThresholds)) {
          issues.push({
            severity: 'ERROR',
            section_id: 'VIS-5.1',
            code: 'MISSING_THRESHOLD',
            message: `Missing threshold ${expT}`,
            line_number: tbl.start_line,
          });
        }
      }
    }
  }

  const isValid = !issues.some((i) => i.severity === 'ERROR');
  const spec: VISProtocolSpec = {
    source_file: sourceName,
    document_title: docTitle,
    reference_date: refDate,
    due_this_week_start: weekStart,
    due_this_week_end: weekEnd,
    counting_conventions: countingConventions,
    anc_rules: ancRules,
    td_rules: {
      rule_id: 'VIS-2.2',
      source_section: 'VIS-2.2',
      clinical_source: 'IMM-4.1',
      booster_eligible_flag: 'Y',
      booster_item: 'Td-BST',
      non_booster_items: ['Td-1', 'Td-2'],
      td1_or_bst_due_anchor: 'first_recorded_anc_visit_date',
      suppress_if_no_anc_visit: true,
      td2_due_offset_days: countingConventions.td2_gap_days ?? 28,
      td2_requires: 'Td-1',
      grace_days: countingConventions.grace_days ?? 28,
      only_while_pregnant: true,
    },
    hrp_rule: {
      rule_id: 'VIS-2.3',
      source_section: 'VIS-2.3',
      clinical_sources: ['ESC-2.3', 'ESC-2.5', 'ANC-3.2', 'ANC-4.1'],
      is_block_rule: true,
      item: 'HRP-followup',
      status: 'due_today',
      priority: 1,
      conditions: {
        pregnant: 'Y',
        hb_below_gdl: highRiskThresholds.pregnancy_hb_below_gdl,
        bp_systolic_at_or_above: highRiskThresholds.systolic_at_or_above,
        bp_diastolic_at_or_above: highRiskThresholds.diastolic_at_or_above,
      },
    },
    vaccine_rules: vaccineRules,
    vaccine_exceptions: {
      source_section: 'VIS-3.1',
      vaccine_list_age_to_days: countingConventions.vaccine_list_age_to_days ?? 2554,
      grace_days: countingConventions.grace_days ?? 28,
      overdue_rule: 'min(due_date + grace_days, dob + not_after_age_days)',
      exclude_if_due_date_after_not_after_age: true,
      exclude_if_age_gt_not_after_age: true,
      not_listed_vaccines: ['JE', 'Vitamin A', 'Td (10/16 years)', 'HPV'],
    },
    hbnc_schedules: hbncSchedules,
    high_risk_thresholds: highRiskThresholds,
    high_risk_criteria: [
      { rule_id: 'VIS-5.1:pregnant_severe_anaemia_or_htn', source_section: 'VIS-5.1' },
      { rule_id: 'VIS-5.1:newborn', source_section: 'VIS-5.1' },
      { rule_id: 'VIS-5.1:child_sam_or_oedema', source_section: 'VIS-5.1' },
      { rule_id: 'VIS-5.1:ncd_high_bp', source_section: 'VIS-5.1' },
    ],
    muac_rule: {
      rule_id: 'VIS-5.2',
      source_section: 'VIS-5.2',
      clinical_source: 'NUT-1.1',
      is_block_rule: true,
      item: 'MUAC-check',
      followup_interval_days: countingConventions.followup_interval_days ?? 30,
      age_from_days: countingConventions.muac_age_from_days ?? 184,
      lookahead_age_from_days:
        (countingConventions.muac_age_from_days ?? 184) -
        (countingConventions.upcoming_horizon_days ?? 6),
      age_to_days: countingConventions.muac_age_to_days ?? 1824,
      grace_days: countingConventions.grace_days ?? 28,
    },
    ncd_rules: {
      rule_id: 'VIS-5.3',
      source_section: 'VIS-5.3',
      clinical_source: 'NCD-2.1',
      condition_map: {
        HTN: ['BP-followup'],
        DM: ['Sugar-followup'],
        'HTN+DM': ['BP-followup', 'Sugar-followup'],
      },
      followup_interval_days: countingConventions.followup_interval_days ?? 30,
      grace_days: countingConventions.grace_days ?? 28,
      missing_check_date_status: 'overdue',
    },
    priority_tiers: [
      {
        priority: 1,
        applies_to_statuses: ['overdue', 'due_today'],
        requires_high_risk: true,
        description: 'High-risk member with overdue or due_today item',
        source_section: 'VIS-6.1',
      },
      {
        priority: 2,
        applies_to_statuses: ['overdue', 'due_today'],
        requires_high_risk: false,
        description: 'All other overdue or due_today items',
        source_section: 'VIS-6.1',
      },
      {
        priority: 3,
        applies_to_statuses: ['due_this_week'],
        requires_high_risk: null,
        description: 'Upcoming items due within next 6 days, for everyone',
        source_section: 'VIS-6.1',
      },
    ],
    output_schema: {
      source_section: 'VIS-6.2',
      required_columns: ['member_id', 'due_item', 'priority'],
      allowed_priorities: [1, 2, 3],
      omit_members_with_nothing_due: true,
    },
    sources,
    sections,
    issues,
    is_valid: isValid,
  };

  if (strict && !spec.is_valid) {
    const errs = issues
      .filter((i) => i.severity === 'ERROR')
      .map((i) => `[${i.section_id}:${i.code}] ${i.message}`)
      .join('; ');
    throw new VISParseError(`VIS protocol validation failed: ${errs}`);
  }

  return spec;
}
