/**
 * Visit-list pipeline orchestrator matching FULL_CODE/data_engine/visit_list.py.
 */

import { CleaningAuditReport, cleanRegister } from './cleaner';
import { TODAY_ISO } from './config';
import {
  loadAshasFromCsv,
  loadHouseholdRegisterFromCsv,
  loadHouseholdsFromCsv,
  RawAshaRow,
  RawHouseholdRow,
  RawRegisterRow,
} from './loader';
import {
  EnrichedRegisterRow,
  enrichWithMappings,
  MappingValidationResult,
  validateMappings,
} from './mapping';
import { evaluateRegister, VisitItem } from './rules';
import { parseVisMarkdown, VISProtocolSpec } from './visParser';

export interface VisitSubmissionRow {
  member_id: string;
  due_item: string;
  priority: 1 | 2 | 3;
}

export interface VisitPipelineResult {
  spec: VISProtocolSpec;
  cleaningAudit: CleaningAuditReport;
  mappingValidation: MappingValidationResult;
  ashas: RawAshaRow[];
  households: RawHouseholdRow[];
  enrichedRegister: EnrichedRegisterRow[];
  visitItems: VisitItem[];
  submissionRows: VisitSubmissionRow[];
}

export function runVisitPipelineFromTables(params: {
  ashas: RawAshaRow[];
  households: RawHouseholdRow[];
  register: RawRegisterRow[];
  visMarkdown: string;
  todayIso?: string;
}): VisitPipelineResult {
  const todayIso = params.todayIso ?? TODAY_ISO;
  const spec = parseVisMarkdown(params.visMarkdown, '09_VIS_daily_visit_list_rules.md', true);

  const canonicalVaccines = spec.vaccine_rules.map((v) => v.item);
  const { cleanedRows, audit } = cleanRegister(params.register, canonicalVaccines);
  const mappingRes = validateMappings(cleanedRows, params.households, params.ashas);
  if (!mappingRes.is_valid) {
    throw new Error(`Mapping validation failed with ${mappingRes.issues.length} issues`);
  }

  const enrichedRegister = enrichWithMappings(cleanedRows, params.households, params.ashas);
  const visitItems = evaluateRegister(enrichedRegister, spec, todayIso);
  const submissionRows: VisitSubmissionRow[] = visitItems.map((item) => ({
    member_id: item.member_id,
    due_item: item.due_item,
    priority: item.priority,
  }));

  return {
    spec,
    cleaningAudit: audit,
    mappingValidation: mappingRes,
    ashas: params.ashas,
    households: params.households,
    enrichedRegister,
    visitItems,
    submissionRows,
  };
}

export function runVisitPipelineFromCsv(params: {
  ashasCsv: string;
  householdsCsv: string;
  registerCsv: string;
  visMarkdown: string;
  todayIso?: string;
}): VisitPipelineResult {
  return runVisitPipelineFromTables({
    ashas: loadAshasFromCsv(params.ashasCsv),
    households: loadHouseholdsFromCsv(params.householdsCsv),
    register: loadHouseholdRegisterFromCsv(params.registerCsv),
    visMarkdown: params.visMarkdown,
    todayIso: params.todayIso,
  });
}
