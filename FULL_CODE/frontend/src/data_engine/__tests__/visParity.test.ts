import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hydrateRawRegisterRow, parseCsvText, REQUIRED_REGISTER_COLUMNS } from '../loader';
import { runVisitPipelineFromCsv, runVisitPipelineFromTables } from '../visitList';

const REPO_ROOT = resolve(__dirname, '../../../../..');
const DATA_DIR = resolve(REPO_ROOT, 'data');
const SUBMISSION_CSV = resolve(REPO_ROOT, 'submission/H5_visit_list.csv');
const HAS_REAL_DATA = existsSync(resolve(DATA_DIR, 'household_register.csv'));

function makeRegisterRow(overrides: Record<string, string>) {
  const base: Record<string, string> = {};
  for (const col of REQUIRED_REGISTER_COLUMNS) {
    base[col] = '';
  }
  return hydrateRawRegisterRow({ ...base, ...overrides });
}

describe('TypeScript VIS Engine Parity & Rule Regression', () => {
  it.skipIf(!HAS_REAL_DATA)(
    'achieves 39/39 exact match against dev_truth_visit_list.csv and 346/346 parity with Python submission/H5_visit_list.csv',
    () => {
      const ashasCsv = readFileSync(resolve(DATA_DIR, 'ashas.csv'), 'utf-8');
      const householdsCsv = readFileSync(resolve(DATA_DIR, 'households.csv'), 'utf-8');
      const registerCsv = readFileSync(resolve(DATA_DIR, 'household_register.csv'), 'utf-8');
      const visMarkdown = readFileSync(
        resolve(DATA_DIR, 'protocols/09_VIS_daily_visit_list_rules.md'),
        'utf-8',
      );

      const res = runVisitPipelineFromCsv({
        ashasCsv,
        householdsCsv,
        registerCsv,
        visMarkdown,
      });

      expect(res.spec.is_valid).toBe(true);
      expect(res.mappingValidation.is_valid).toBe(true);
      expect(res.enrichedRegister).toHaveLength(2234);
      expect(res.ashas).toHaveLength(5);
      expect(res.households).toHaveLength(500);

      // 1. Check 39/39 dev truth match (member_id, due_item, priority, status — matching visit_list.py compare_against_dev_truth)
      const devScopeRows = parseCsvText(
        readFileSync(resolve(DATA_DIR, 'dev_truth_visit_scope.csv'), 'utf-8'),
      ).rows;
      const scopeIds = new Set(devScopeRows.map((r) => r.member_id.trim()));
      expect(scopeIds.size).toBe(229);

      const devTruthRows = parseCsvText(
        readFileSync(resolve(DATA_DIR, 'dev_truth_visit_list.csv'), 'utf-8'),
      ).rows;
      expect(devTruthRows).toHaveLength(39);

      const actualDevItems = res.visitItems
        .filter((i) => scopeIds.has(i.member_id))
        .map((i) => ({
          member_id: i.member_id,
          due_item: i.due_item,
          priority: String(i.priority),
          status: i.status,
        }))
        .sort((a, b) =>
          `${a.member_id}:${a.due_item}`.localeCompare(`${b.member_id}:${b.due_item}`),
        );

      const expectedDevItems = devTruthRows
        .map((r) => ({
          member_id: r.member_id.trim(),
          due_item: r.due_item.trim(),
          priority: r.priority.trim(),
          status: r.status.trim(),
        }))
        .sort((a, b) =>
          `${a.member_id}:${a.due_item}`.localeCompare(`${b.member_id}:${b.due_item}`),
        );

      expect(actualDevItems).toEqual(expectedDevItems);

      // 2. Check 346/346 exact parity against Python submission/H5_visit_list.csv
      const pythonRows = parseCsvText(readFileSync(SUBMISSION_CSV, 'utf-8')).rows.map((r) => ({
        member_id: r.member_id.trim(),
        due_item: r.due_item.trim(),
        priority: Number(r.priority.trim()),
      }));
      expect(pythonRows).toHaveLength(346);
      expect(res.submissionRows).toEqual(pythonRows);
    },
  );

  it.skipIf(!HAS_REAL_DATA)(
    'covers all VIS rule categories (ANC, Td, HRP, Vaccines, HBNC, MUAC, NCD) and cleaning edge cases',
    () => {
      const visMarkdown = readFileSync(
        resolve(DATA_DIR, 'protocols/09_VIS_daily_visit_list_rules.md'),
        'utf-8',
      );

      const res = runVisitPipelineFromTables({
        ashas: [
          {
            asha_id: 'ASHA-T1',
            asha_name: 'Test Asha',
            villages: 'TestVillage',
            village_list: ['TestVillage'],
          },
        ],
        households: [
          {
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            house_no: 'TV-01',
            head_member_id: 'M-PREG',
            head_name: 'Pregnant HighRisk',
            members_count: '5',
          },
        ],
        register: [
          // 1. Pregnant woman with Hb < 7 (HRP + overdue ANC-2 past EDD + Td-1)
          makeRegisterRow({
            member_id: 'M-PREG',
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            name: 'Pregnant HighRisk',
            relation: 'Head',
            sex: 'F',
            dob: '1998-01-01',
            pregnant: 'Y',
            lmp_date: '2026-01-01',
            edd: '2026-10-08',
            anc_visit_dates: '2026-03-01',
            last_anc_bp: '120/80',
            last_hb_gdl: '6.5',
            td_booster_eligible: 'N',
          }),
          // 2. Pregnant woman with no ANC yet -> ANC-1 due_this_week, Td suppressed
          makeRegisterRow({
            member_id: 'M-NOANC',
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            name: 'No ANC Yet',
            relation: 'Wife',
            sex: 'F',
            dob: '1999-05-05',
            pregnant: 'Y',
            lmp_date: '2026-10-29',
            td_booster_eligible: 'N',
          }),
          // 3. Newborn 9 days old (home delivery, D1/D3/D7 done -> D14 due_this_week P3; BCG due_today P1)
          makeRegisterRow({
            member_id: 'M-NB',
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            name: 'Newborn Baby',
            relation: 'Son',
            sex: 'M',
            dob: '2026-10-17',
            place_of_delivery: 'home',
            birth_weight_kg: '2.8',
            hbnc_visits_done: '1;3;7',
            child_vaccines: 'HepB-0:2026-10-17;OPV-0:2026-10-17',
          }),
          // 4. Child 184 days old with SAM MUAC < 11.5, messy vaccine spelling, duplicate, unknown code
          makeRegisterRow({
            member_id: 'M-CHILD',
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            name: 'Toddler',
            relation: 'Daughter',
            sex: 'F',
            dob: '2026-04-25',
            child_vaccines: 'bcg:2026-04-25;PENTA 1:2026-06-20;penta1:2026-06-15;JE:2026-07-01',
            last_muac_cm: '11.2',
            last_muac_date: '2026-09-20',
            bilateral_pitting_oedema: 'N',
          }),
          // 5. NCD patient HTN+DM with 0/0 BP placeholder & blank sugar date -> both follow-ups due, P2
          makeRegisterRow({
            member_id: 'M-NCD',
            household_id: 'HH-T1',
            village: 'TestVillage',
            asha_id: 'ASHA-T1',
            name: 'NCD Elder',
            relation: 'Father',
            sex: 'M',
            dob: '1960-01-01',
            ncd_condition: 'HTN+DM',
            last_bp_check_date: '2026-09-26',
            last_bp_reading: '0/0',
          }),
        ],
        visMarkdown,
      });

      const byMember = new Map<string, typeof res.visitItems>();
      for (const item of res.visitItems) {
        const list = byMember.get(item.member_id) ?? [];
        list.push(item);
        byMember.set(item.member_id, list);
      }

      const pregItems = byMember.get('M-PREG') ?? [];
      expect(pregItems.map((i) => `${i.due_item}:${i.priority}:${i.status}`).sort()).toEqual([
        'ANC-2:1:overdue',
        'HRP-followup:1:due_today',
        'Td-1:1:overdue',
      ]);

      const noAncItems = byMember.get('M-NOANC') ?? [];
      expect(noAncItems.map((i) => `${i.due_item}:${i.priority}:${i.status}`)).toEqual([
        'ANC-1:3:due_this_week',
      ]);

      const nbItems = byMember.get('M-NB') ?? [];
      expect(nbItems.map((i) => `${i.due_item}:${i.priority}:${i.status}`).sort()).toEqual([
        'BCG:1:due_today',
        'HBNC-D14:3:due_this_week',
      ]);

      const childRow = res.enrichedRegister.find((r) => r.member_id === 'M-CHILD');
      expect(childRow?.child_vaccines_clean['Penta-1']).toBe('2026-06-15');
      expect(childRow?.child_vaccines_unknown).toEqual(['JE:2026-07-01']);
      const childItems = byMember.get('M-CHILD') ?? [];
      expect(childItems.some((i) => i.due_item === 'MUAC-check' && i.priority === 1)).toBe(true);
      expect(childItems.some((i) => i.due_item === 'Penta-2' && i.priority === 1)).toBe(true);

      const ncdRow = res.enrichedRegister.find((r) => r.member_id === 'M-NCD');
      expect(ncdRow?.last_bp_reading_parsed).toBeNull();
      const ncdItems = byMember.get('M-NCD') ?? [];
      expect(ncdItems.map((i) => `${i.due_item}:${i.priority}:${i.status}`).sort()).toEqual([
        'BP-followup:2:due_today',
        'Sugar-followup:2:overdue',
      ]);
    },
  );
});
