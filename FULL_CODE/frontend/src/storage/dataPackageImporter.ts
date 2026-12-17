/**
 * Versioned Offline Data Package loader, validator, and SQLite importer.
 * Runs the TypeScript VIS engine locally during import and whenever the device's
 * local operational calendar date changes, while preserving completions,
 * credentials, and alert acknowledgements.
 */

import { AuditEvent } from '../data_engine/cleaner';
import { TODAY_ISO, diffDaysIso } from '../data_engine/config';
import { hydrateRawRegisterRow, RawAshaRow, RawHouseholdRow } from '../data_engine/loader';
import {
  buildVisitExplanation,
  extractMemberDataQualityFlags,
  VIS_RULE_VERSION,
} from '../data_engine/prioritizationExplain';
import { runVisitPipelineFromTables, VisitPipelineResult } from '../data_engine/visitList';
import { DataQualityFlag } from '../types/domain';
import { getOperationalDateIso } from '../utils/operationalDate';
import { SqliteDatabase } from './sqliteDriver';

export interface OfflinePackageAsha {
  asha_id: string;
  asha_name: string;
  villages: string[];
}

export interface OfflinePackageHousehold {
  household_id: string;
  village: string;
  asha_id: string;
  house_no: string;
  head_member_id: string;
  head_name: string;
  members_count: number;
}

export interface OfflineDataPackage {
  package_version: string;
  schema_version: number;
  generated_at: string;
  reference_date: string;
  synthetic_data_only: boolean;
  contains_credentials: boolean;
  source_checksum: string;
  counts: {
    ashas: number;
    households: number;
    members: number;
    expected_visit_items: number;
  };
  vis_protocol: {
    document_title: string;
    reference_date: string;
    section_count: number;
    sections: Array<{
      section_id: string;
      group_id: string;
      title: string;
      is_block_rule: boolean;
    }>;
    markdown: string;
  };
  ashas: OfflinePackageAsha[];
  households: OfflinePackageHousehold[];
  members: Array<Record<string, string>>;
}

export interface PackageImportResult {
  status: 'imported' | 'recalculated_for_date' | 'already_up_to_date';
  package_version: string;
  reference_date: string;
  evaluated_date: string;
  source_checksum: string;
  counts: {
    ashas: number;
    households: number;
    members: number;
    visits: number;
  };
}

export function validateAndEvaluatePackage(
  pkg: OfflineDataPackage,
  evaluationDateIso: string = getOperationalDateIso(),
): VisitPipelineResult {
  if (!pkg || typeof pkg !== 'object') {
    throw new Error('Offline data package is missing or malformed.');
  }
  if (pkg.contains_credentials !== false) {
    throw new Error('Offline data package rejected: contains_credentials must be false.');
  }
  if (pkg.reference_date !== TODAY_ISO) {
    throw new Error(
      `Offline data package snapshot reference_date (${pkg.reference_date}) != expected ${TODAY_ISO}.`,
    );
  }
  if (!pkg.vis_protocol?.markdown) {
    throw new Error('Offline data package is missing VIS protocol Markdown.');
  }

  const seenAshas = new Set<string>();
  const rawAshas: RawAshaRow[] = pkg.ashas.map((a) => {
    const aid = String(a.asha_id ?? '').trim();
    if (!aid || seenAshas.has(aid)) {
      throw new Error(`Invalid or duplicate asha_id in package: ${aid}`);
    }
    seenAshas.add(aid);
    return {
      asha_id: aid,
      asha_name: String(a.asha_name ?? '').trim(),
      villages: (a.villages ?? []).join(';'),
      village_list: (a.villages ?? []).map((v) => String(v).trim()).filter(Boolean),
    };
  });

  const seenHouseholds = new Set<string>();
  const rawHouseholds: RawHouseholdRow[] = pkg.households.map((h) => {
    const hid = String(h.household_id ?? '').trim();
    if (!hid || seenHouseholds.has(hid)) {
      throw new Error(`Invalid or duplicate household_id in package: ${hid}`);
    }
    seenHouseholds.add(hid);
    return {
      household_id: hid,
      village: String(h.village ?? '').trim(),
      asha_id: String(h.asha_id ?? '').trim(),
      house_no: String(h.house_no ?? '').trim(),
      head_member_id: String(h.head_member_id ?? '').trim(),
      head_name: String(h.head_name ?? '').trim(),
      members_count: String(h.members_count ?? ''),
    };
  });

  const rawRegister = pkg.members.map((m) => hydrateRawRegisterRow(m));

  const pipeline = runVisitPipelineFromTables({
    ashas: rawAshas,
    households: rawHouseholds,
    register: rawRegister,
    visMarkdown: pkg.vis_protocol.markdown,
    todayIso: evaluationDateIso,
  });

  if (pipeline.cleaningAudit.rejected_records.length > 0) {
    throw new Error(
      `Package contains ${pipeline.cleaningAudit.rejected_records.length} rejected member records.`,
    );
  }

  return pipeline;
}

function groupAuditEventsByMember(events: AuditEvent[]): Map<string, AuditEvent[]> {
  const byMember = new Map<string, AuditEvent[]>();
  for (const ev of events) {
    const arr = byMember.get(ev.member_id);
    if (arr) {
      arr.push(ev);
    } else {
      byMember.set(ev.member_id, [ev]);
    }
  }
  return byMember;
}

function buildMemberProfilePayload(
  m: VisitPipelineResult['enrichedRegister'][number],
  evalDate: string,
  memberAuditEvents: AuditEvent[] = [],
) {
  const ageDays = m.dob_date ? diffDaysIso(evalDate, m.dob_date) : null;
  const dataQualityFlags: DataQualityFlag[] = extractMemberDataQualityFlags(
    m,
    memberAuditEvents,
    evalDate,
  );
  return {
    ageDays,
    dataQualityFlags,
    profilePayload: {
      member_id: m.member_id,
      name: m.name,
      relation: m.relation,
      sex: m.sex,
      dob: m.dob_date || null,
      age_days: ageDays,
      household_id: m.household_id,
      house_no: m.house_no,
      village: m.village,
      asha_id: m.asha_id,
      asha_name: m.asha_name,
      pregnant: m.pregnant_clean || null,
      lmp_date: m.lmp_date_parsed,
      edd: m.edd_date_parsed,
      anc_visits_count: m.anc_visit_dates_clean.length,
      last_anc_bp: m.last_anc_bp_parsed ? m.last_anc_bp_parsed.normalized_str : null,
      last_hb_gdl: m.last_hb_gdl_clean,
      td_booster_eligible: m.td_booster_eligible_clean || null,
      td_doses: m.td_doses_clean,
      place_of_delivery: m.place_of_delivery_clean || null,
      birth_weight_kg: m.birth_weight_kg_clean,
      hbnc_visits_done: m.hbnc_visits_done_clean,
      child_vaccines: m.child_vaccines_clean,
      last_muac_cm: m.last_muac_cm_clean,
      last_muac_date: m.last_muac_date_parsed,
      bilateral_pitting_oedema: m.bilateral_pitting_oedema_clean || null,
      ncd_condition: m.ncd_condition_clean || null,
      last_bp_check_date: m.last_bp_check_date_parsed,
      last_bp_reading: m.last_bp_reading_parsed ? m.last_bp_reading_parsed.normalized_str : null,
      last_sugar_check_date: m.last_sugar_check_date_parsed,
      last_rbs_mg_dl: m.last_rbs_mg_dl_clean,
      data_quality_flags: dataQualityFlags,
    },
  };
}

async function syncEvaluatedVisitsInTransaction(
  db: SqliteDatabase,
  pipeline: VisitPipelineResult,
  evaluationDateIso: string,
): Promise<void> {
  const evaluatedAt = new Date().toISOString();
  const memberRowById = new Map(pipeline.enrichedRegister.map((r) => [r.member_id, r]));
  const completedRows = await db.query<{ visit_key: string }>(
    `SELECT visit_key FROM visit_completion;`,
  );
  const completedSet = new Set(completedRows.map((r) => r.visit_key));
  const activeVisitKeys = new Set<string>();

  for (const item of pipeline.visitItems) {
    const m = memberRowById.get(item.member_id);
    const visitKey = `${item.member_id}::${item.due_item}`;
    activeVisitKeys.add(visitKey);
    const explanationJson = JSON.stringify(
      buildVisitExplanation(item, m, evaluationDateIso, evaluatedAt),
    );

    await db.run(
      `INSERT INTO visit (
        visit_key, member_id, member_name, household_id, house_no, village, asha_id,
        due_item, priority, status, due_date, is_high_risk, source_section, rule_id,
        rule_version, explanation_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(visit_key) DO UPDATE SET
        member_name = excluded.member_name,
        house_no = excluded.house_no,
        village = excluded.village,
        asha_id = excluded.asha_id,
        priority = excluded.priority,
        status = excluded.status,
        due_date = excluded.due_date,
        is_high_risk = excluded.is_high_risk,
        source_section = excluded.source_section,
        rule_id = excluded.rule_id,
        rule_version = excluded.rule_version,
        explanation_json = excluded.explanation_json;`,
      [
        visitKey,
        item.member_id,
        m?.name ?? item.member_id,
        item.household_id,
        m?.house_no ?? '',
        item.village,
        item.asha_id,
        item.due_item,
        item.priority,
        item.status,
        item.due_date,
        item.is_high_risk ? 1 : 0,
        item.source_section,
        item.rule_id,
        VIS_RULE_VERSION,
        explanationJson,
      ],
    );
  }

  // Delete stale visit rows only if they are NOT referenced by visit_completion
  const existingVisits = await db.query<{ visit_key: string }>(`SELECT visit_key FROM visit;`);
  for (const row of existingVisits) {
    if (!activeVisitKeys.has(row.visit_key) && !completedSet.has(row.visit_key)) {
      await db.run(`DELETE FROM visit WHERE visit_key = ?;`, [row.visit_key]);
    }
  }
}

/**
 * Recalculates age_days and VIS daily visit statuses/priorities for a new local operational date
 * directly from stored SQLite register rows and VIS protocol markdown.
 */
export async function recalculateVisitsFromStoredRegister(
  db: SqliteDatabase,
  operationalDateIso: string,
): Promise<{ visitsCount: number }> {
  const metaRows = await db.query<{ vis_markdown: string | null }>(
    `SELECT vis_markdown FROM data_package_metadata WHERE package_id = 'active';`,
  );
  if (metaRows.length === 0 || !metaRows[0].vis_markdown) {
    throw new Error('Cannot recalculate VIS rules: vis_markdown is missing from SQLite metadata.');
  }
  const visMarkdown = metaRows[0].vis_markdown;

  const ashaRows = await db.query<{ asha_id: string; asha_name: string; villages_json: string }>(
    `SELECT asha_id, asha_name, villages_json FROM asha;`,
  );
  const hhRows = await db.query<{
    household_id: string;
    village: string;
    asha_id: string;
    house_no: string;
    head_member_id: string;
    head_name: string;
    members_count: number;
  }>(
    `SELECT household_id, village, asha_id, house_no, head_member_id, head_name, members_count
     FROM household;`,
  );
  const memberRows = await db.query<{ raw_register_json: string | null }>(
    `SELECT raw_register_json FROM member;`,
  );
  if (memberRows.some((m) => !m.raw_register_json)) {
    throw new Error('Cannot recalculate VIS rules: raw_register_json missing in SQLite.');
  }

  const rawAshas: RawAshaRow[] = ashaRows.map((a) => {
    const vList = JSON.parse(a.villages_json) as string[];
    return {
      asha_id: a.asha_id,
      asha_name: a.asha_name,
      villages: vList.join(';'),
      village_list: vList,
    };
  });
  const rawHouseholds: RawHouseholdRow[] = hhRows.map((h) => ({
    household_id: h.household_id,
    village: h.village,
    asha_id: h.asha_id,
    house_no: h.house_no,
    head_member_id: h.head_member_id,
    head_name: h.head_name,
    members_count: String(h.members_count),
  }));
  const rawRegister = memberRows.map((m) =>
    hydrateRawRegisterRow(JSON.parse(m.raw_register_json!) as Record<string, string>),
  );

  const pipeline = runVisitPipelineFromTables({
    ashas: rawAshas,
    households: rawHouseholds,
    register: rawRegister,
    visMarkdown,
    todayIso: operationalDateIso,
  });

  const auditByMember = groupAuditEventsByMember(pipeline.cleaningAudit.events);

  await db.transaction(async () => {
    for (const m of pipeline.enrichedRegister) {
      const { ageDays, dataQualityFlags, profilePayload } = buildMemberProfilePayload(
        m,
        operationalDateIso,
        auditByMember.get(m.member_id) ?? [],
      );
      await db.run(
        `UPDATE member SET age_days = ?, raw_json = ?, data_quality_flags_json = ? WHERE member_id = ?;`,
        [ageDays, JSON.stringify(profilePayload), JSON.stringify(dataQualityFlags), m.member_id],
      );
    }

    await syncEvaluatedVisitsInTransaction(db, pipeline, operationalDateIso);

    await db.run(
      `UPDATE data_package_metadata
       SET last_evaluated_date = ?, visits_count = ?
       WHERE package_id = 'active';`,
      [operationalDateIso, pipeline.visitItems.length],
    );
  });

  return { visitsCount: pipeline.visitItems.length };
}

export async function importOfflineDataPackageIfNeeded(
  db: SqliteDatabase,
  pkg: OfflineDataPackage,
  operationalDateIso: string = getOperationalDateIso(),
): Promise<PackageImportResult> {
  const existing = await db.query<{
    package_version: string;
    source_checksum: string;
    reference_date: string;
    last_evaluated_date: string | null;
    vis_markdown: string | null;
    ashas_count: number;
    households_count: number;
    members_count: number;
    visits_count: number;
  }>(
    `SELECT package_version, source_checksum, reference_date, last_evaluated_date, vis_markdown,
            ashas_count, households_count, members_count, visits_count
     FROM data_package_metadata WHERE package_id = 'active';`,
  );

  const rawSample = await db.query<{ raw_register_json: string | null }>(
    `SELECT raw_register_json FROM member LIMIT 1;`,
  );
  const hasRawRegister =
    rawSample.length > 0 && Boolean(rawSample[0].raw_register_json);

  if (
    existing.length > 0 &&
    existing[0].source_checksum === pkg.source_checksum &&
    Boolean(existing[0].vis_markdown) &&
    hasRawRegister
  ) {
    const row = existing[0];
    const missingExplain = await db.query<{ visit_key: string }>(
      `SELECT visit_key FROM visit WHERE explanation_json IS NULL LIMIT 1;`,
    );
    const missingFlags = await db.query<{ member_id: string }>(
      `SELECT member_id FROM member WHERE data_quality_flags_json IS NULL LIMIT 1;`,
    );
    const needsV2Hydration = missingExplain.length > 0 || missingFlags.length > 0;
    if (row.last_evaluated_date !== operationalDateIso || needsV2Hydration) {
      const { visitsCount } = await recalculateVisitsFromStoredRegister(db, operationalDateIso);
      return {
        status: 'recalculated_for_date',
        package_version: row.package_version,
        reference_date: row.reference_date,
        evaluated_date: operationalDateIso,
        source_checksum: row.source_checksum,
        counts: {
          ashas: Number(row.ashas_count),
          households: Number(row.households_count),
          members: Number(row.members_count),
          visits: visitsCount,
        },
      };
    }

    return {
      status: 'already_up_to_date',
      package_version: row.package_version,
      reference_date: row.reference_date,
      evaluated_date: operationalDateIso,
      source_checksum: row.source_checksum,
      counts: {
        ashas: Number(row.ashas_count),
        households: Number(row.households_count),
        members: Number(row.members_count),
        visits: Number(row.visits_count),
      },
    };
  }

  const pipeline = validateAndEvaluatePackage(pkg, operationalDateIso);
  const importedAt = new Date().toISOString();

  const hhCounts = new Map<string, number>();
  const memberCounts = new Map<string, number>();
  for (const hh of pipeline.households) {
    hhCounts.set(hh.asha_id, (hhCounts.get(hh.asha_id) ?? 0) + 1);
  }
  for (const m of pipeline.enrichedRegister) {
    memberCounts.set(m.asha_id, (memberCounts.get(m.asha_id) ?? 0) + 1);
  }

  const auditByMember = groupAuditEventsByMember(pipeline.cleaningAudit.events);

  const rawMemberById = new Map<string, Record<string, string>>();
  for (const rawM of pkg.members) {
    rawMemberById.set(String(rawM.member_id ?? '').trim(), rawM);
  }

  await db.transaction(async () => {
    for (const a of pipeline.ashas) {
      await db.run(
        `INSERT INTO asha (asha_id, asha_name, villages_json, households_count, members_count)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(asha_id) DO UPDATE SET
           asha_name = excluded.asha_name,
           villages_json = excluded.villages_json,
           households_count = excluded.households_count,
           members_count = excluded.members_count;`,
        [
          a.asha_id,
          a.asha_name,
          JSON.stringify(a.village_list),
          hhCounts.get(a.asha_id) ?? 0,
          memberCounts.get(a.asha_id) ?? 0,
        ],
      );
    }

    for (const hh of pipeline.households) {
      await db.run(
        `INSERT INTO household (household_id, house_no, village, asha_id, head_member_id, head_name, members_count)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(household_id) DO UPDATE SET
           house_no = excluded.house_no,
           village = excluded.village,
           asha_id = excluded.asha_id,
           head_member_id = excluded.head_member_id,
           head_name = excluded.head_name,
           members_count = excluded.members_count;`,
        [
          hh.household_id,
          hh.house_no,
          hh.village,
          hh.asha_id,
          hh.head_member_id,
          hh.head_name,
          Number.parseInt(hh.members_count, 10),
        ],
      );
    }

    for (const m of pipeline.enrichedRegister) {
      const { ageDays, dataQualityFlags, profilePayload } = buildMemberProfilePayload(
        m,
        operationalDateIso,
        auditByMember.get(m.member_id) ?? [],
      );
      const rawRegisterObj = rawMemberById.get(m.member_id) ?? {};

      await db.run(
        `INSERT INTO member (
          member_id, household_id, village, asha_id, name, relation, sex, dob, age_days,
          pregnant, lmp_date, edd, anc_visits_count, last_anc_bp, last_hb_gdl,
          td_booster_eligible, td_doses_json, place_of_delivery, birth_weight_kg,
          hbnc_visits_done_json, child_vaccines_json, last_muac_cm, last_muac_date,
          bilateral_pitting_oedema, ncd_condition, last_bp_check_date, last_bp_reading,
          last_sugar_check_date, last_rbs_mg_dl, raw_json, raw_register_json, data_quality_flags_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(member_id) DO UPDATE SET
          household_id = excluded.household_id,
          village = excluded.village,
          asha_id = excluded.asha_id,
          name = excluded.name,
          relation = excluded.relation,
          sex = excluded.sex,
          dob = excluded.dob,
          age_days = excluded.age_days,
          pregnant = excluded.pregnant,
          lmp_date = excluded.lmp_date,
          edd = excluded.edd,
          anc_visits_count = excluded.anc_visits_count,
          last_anc_bp = excluded.last_anc_bp,
          last_hb_gdl = excluded.last_hb_gdl,
          td_booster_eligible = excluded.td_booster_eligible,
          td_doses_json = excluded.td_doses_json,
          place_of_delivery = excluded.place_of_delivery,
          birth_weight_kg = excluded.birth_weight_kg,
          hbnc_visits_done_json = excluded.hbnc_visits_done_json,
          child_vaccines_json = excluded.child_vaccines_json,
          last_muac_cm = excluded.last_muac_cm,
          last_muac_date = excluded.last_muac_date,
          bilateral_pitting_oedema = excluded.bilateral_pitting_oedema,
          ncd_condition = excluded.ncd_condition,
          last_bp_check_date = excluded.last_bp_check_date,
          last_bp_reading = excluded.last_bp_reading,
          last_sugar_check_date = excluded.last_sugar_check_date,
          last_rbs_mg_dl = excluded.last_rbs_mg_dl,
          raw_json = excluded.raw_json,
          raw_register_json = excluded.raw_register_json,
          data_quality_flags_json = excluded.data_quality_flags_json;`,
        [
          m.member_id,
          m.household_id,
          m.village,
          m.asha_id,
          m.name,
          m.relation,
          m.sex,
          m.dob_date || null,
          ageDays,
          m.pregnant_clean || null,
          m.lmp_date_parsed,
          m.edd_date_parsed,
          m.anc_visit_dates_clean.length,
          m.last_anc_bp_parsed ? m.last_anc_bp_parsed.normalized_str : null,
          m.last_hb_gdl_clean,
          m.td_booster_eligible_clean || null,
          JSON.stringify(m.td_doses_clean),
          m.place_of_delivery_clean || null,
          m.birth_weight_kg_clean,
          JSON.stringify(m.hbnc_visits_done_clean),
          JSON.stringify(m.child_vaccines_clean),
          m.last_muac_cm_clean,
          m.last_muac_date_parsed,
          m.bilateral_pitting_oedema_clean || null,
          m.ncd_condition_clean || null,
          m.last_bp_check_date_parsed,
          m.last_bp_reading_parsed ? m.last_bp_reading_parsed.normalized_str : null,
          m.last_sugar_check_date_parsed,
          m.last_rbs_mg_dl_clean,
          JSON.stringify(profilePayload),
          JSON.stringify(rawRegisterObj),
          JSON.stringify(dataQualityFlags),
        ],
      );
    }

    await syncEvaluatedVisitsInTransaction(db, pipeline, operationalDateIso);

    await db.run(
      `INSERT OR REPLACE INTO data_package_metadata (
        package_id, package_version, schema_version, reference_date, generated_at,
        imported_at, source_checksum, ashas_count, households_count, members_count,
        visits_count, vis_protocol_json, vis_markdown, last_evaluated_date
      ) VALUES ('active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        pkg.package_version,
        pkg.schema_version,
        pkg.reference_date,
        pkg.generated_at,
        importedAt,
        pkg.source_checksum,
        pipeline.ashas.length,
        pipeline.households.length,
        pipeline.enrichedRegister.length,
        pipeline.visitItems.length,
        JSON.stringify({
          document_title: pkg.vis_protocol.document_title,
          section_count: pkg.vis_protocol.section_count,
          sections: pkg.vis_protocol.sections,
        }),
        pkg.vis_protocol.markdown,
        operationalDateIso,
      ],
    );
  });

  const integrity = await db.integrityCheck();
  if (!integrity.ok) {
    throw new Error(`SQLite integrity check failed after import: ${integrity.details.join(', ')}`);
  }

  return {
    status: 'imported',
    package_version: pkg.package_version,
    reference_date: pkg.reference_date,
    evaluated_date: operationalDateIso,
    source_checksum: pkg.source_checksum,
    counts: {
      ashas: pipeline.ashas.length,
      households: pipeline.households.length,
      members: pipeline.enrichedRegister.length,
      visits: pipeline.visitItems.length,
    },
  };
}

export async function loadBundledOfflinePackage(): Promise<OfflineDataPackage> {
  const response = await fetch('/offline/data_package.v1.json');
  if (!response.ok) {
    throw new Error(
      `Offline data package (/offline/data_package.v1.json) could not be loaded (HTTP ${response.status}). Run build_offline_package.py before packaging the app.`,
    );
  }
  return (await response.json()) as OfflineDataPackage;
}
