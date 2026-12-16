/**
 * Household-to-member, household-to-ASHA, and ASHA-to-village mapping validation
 * mirroring FULL_CODE/data_engine/mapping.py.
 */

import { CleanedRegisterRow } from './cleaner';
import { RawAshaRow, RawHouseholdRow, RawRegisterRow } from './loader';

export interface MappingIssue {
  category: string;
  entity_id: string;
  details: string;
}

export interface MappingValidationResult {
  total_members: number;
  total_households: number;
  total_ashas: number;
  issues: MappingIssue[];
  is_valid: boolean;
}

export interface EnrichedRegisterRow extends CleanedRegisterRow {
  house_no: string;
  head_member_id: string;
  head_name: string;
  household_members_count: string;
  asha_name: string;
}

export function validateMappings(
  registerRows: RawRegisterRow[],
  householdsRows: RawHouseholdRow[],
  ashasRows: RawAshaRow[],
): MappingValidationResult {
  const issues: MappingIssue[] = [];

  const ashaVillages = new Map<string, Set<string>>();
  for (const row of ashasRows) {
    const aid = String(row.asha_id ?? '').trim();
    const vlist =
      row.village_list ??
      String(row.villages ?? '')
        .split(';')
        .map((v) => v.trim())
        .filter(Boolean);
    if (ashaVillages.has(aid)) {
      issues.push({
        category: 'duplicate_asha_id',
        entity_id: aid,
        details: 'Duplicate asha_id in ashas.csv',
      });
    }
    ashaVillages.set(aid, new Set(vlist));
  }

  const hhLookup = new Map<
    string,
    {
      village: string;
      asha_id: string;
      head_member_id: string;
      head_name: string;
      members_count: string;
    }
  >();

  for (const row of householdsRows) {
    const hid = String(row.household_id ?? '').trim();
    const aid = String(row.asha_id ?? '').trim();
    const village = String(row.village ?? '').trim();
    if (hhLookup.has(hid)) {
      issues.push({
        category: 'duplicate_household_id',
        entity_id: hid,
        details: 'Duplicate household_id in households.csv',
      });
    }
    hhLookup.set(hid, {
      village,
      asha_id: aid,
      head_member_id: String(row.head_member_id ?? '').trim(),
      head_name: String(row.head_name ?? '').trim(),
      members_count: String(row.members_count ?? '').trim(),
    });
    const covered = ashaVillages.get(aid);
    if (!covered) {
      issues.push({
        category: 'unknown_asha_in_household',
        entity_id: hid,
        details: `asha_id ${aid} not in ashas.csv`,
      });
    } else if (!covered.has(village)) {
      issues.push({
        category: 'household_village_not_covered_by_asha',
        entity_id: hid,
        details: `Village ${village} not covered by ${aid}`,
      });
    }
  }

  const regById = new Map<string, { household_id: string; name: string }>();
  const membersPerHh = new Map<string, number>();

  for (const row of registerRows) {
    const mid = String(row.member_id ?? '').trim();
    const hid = String(row.household_id ?? '').trim();
    const village = String(row.village ?? '').trim();
    const aid = String(row.asha_id ?? '').trim();
    regById.set(mid, { household_id: hid, name: String(row.name ?? '').trim() });
    membersPerHh.set(hid, (membersPerHh.get(hid) ?? 0) + 1);

    const hh = hhLookup.get(hid);
    if (!hh) {
      issues.push({
        category: 'unknown_household_in_member',
        entity_id: mid,
        details: `household_id ${hid} missing from households.csv`,
      });
      continue;
    }
    if (village !== hh.village) {
      issues.push({
        category: 'member_household_village_mismatch',
        entity_id: mid,
        details: `member village ${village} != household ${hh.village}`,
      });
    }
    if (aid !== hh.asha_id) {
      issues.push({
        category: 'member_household_asha_mismatch',
        entity_id: mid,
        details: `member asha_id ${aid} != household ${hh.asha_id}`,
      });
    }
    const covered = ashaVillages.get(aid);
    if (!covered) {
      issues.push({
        category: 'unknown_asha_in_member',
        entity_id: mid,
        details: `asha_id ${aid} not in ashas.csv`,
      });
    } else if (!covered.has(village)) {
      issues.push({
        category: 'member_village_not_covered_by_asha',
        entity_id: mid,
        details: `Village ${village} not covered by ${aid}`,
      });
    }
  }

  for (const [hid, hh] of hhLookup.entries()) {
    const actualCnt = membersPerHh.get(hid) ?? 0;
    const declaredCnt = /^-?\d+$/.test(hh.members_count) ? Number.parseInt(hh.members_count, 10) : -1;
    if (actualCnt !== declaredCnt) {
      issues.push({
        category: 'household_members_count_mismatch',
        entity_id: hid,
        details: `Declared members_count=${hh.members_count}, actual=${actualCnt}`,
      });
    }
    const headId = hh.head_member_id;
    const headRec = regById.get(headId);
    if (!headRec) {
      issues.push({
        category: 'missing_household_head_member',
        entity_id: hid,
        details: `head_member_id ${headId} not in register`,
      });
    } else {
      if (headRec.household_id !== hid) {
        issues.push({
          category: 'household_head_wrong_household',
          entity_id: hid,
          details: `head_member_id ${headId} belongs to ${headRec.household_id}`,
        });
      }
      if (headRec.name !== hh.head_name) {
        issues.push({
          category: 'household_head_name_mismatch',
          entity_id: hid,
          details: `head_name ${hh.head_name} != member name ${headRec.name}`,
        });
      }
    }
  }

  return {
    total_members: registerRows.length,
    total_households: householdsRows.length,
    total_ashas: ashasRows.length,
    issues,
    is_valid: issues.length === 0,
  };
}

export function enrichWithMappings(
  cleanedRows: CleanedRegisterRow[],
  householdsRows: RawHouseholdRow[],
  ashasRows: RawAshaRow[],
): EnrichedRegisterRow[] {
  const hhMap = new Map<string, RawHouseholdRow>();
  for (const hh of householdsRows) {
    hhMap.set(String(hh.household_id).trim(), hh);
  }
  const ashaMap = new Map<string, RawAshaRow>();
  for (const a of ashasRows) {
    ashaMap.set(String(a.asha_id).trim(), a);
  }

  return cleanedRows.map((row) => {
    const hh = hhMap.get(String(row.household_id).trim());
    const asha = ashaMap.get(String(row.asha_id).trim());
    return {
      ...row,
      house_no: hh?.house_no ?? '',
      head_member_id: hh?.head_member_id ?? '',
      head_name: hh?.head_name ?? '',
      household_members_count: hh?.members_count ?? '',
      asha_name: asha?.asha_name ?? '',
    };
  });
}
