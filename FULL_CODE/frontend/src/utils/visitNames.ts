import { VisitItemOut } from '../types/domain';
import { formatSince } from './formatDate';
import { getOperationalDateIso } from './operationalDate';

/**
 * Protocol-sourced visit item display names from FULL_CODE/index/sections.json
 * (VIS-2.1..5.3, ANC-1.2, IMM-2.1..4.1, HBNC-1.1, NUT-1.1, NCD-1.2..2.1).
 * Unknown codes intentionally return the raw code without fabricating clinical names.
 */
const PROTOCOL_VISIT_NAMES: Record<string, string> = {
  // ANC check-ups (VIS-2.1 / ANC-1.2)
  'ANC-1': 'ANC check-up 1',
  'ANC-2': 'ANC check-up 2',
  'ANC-3': 'ANC check-up 3',
  'ANC-4': 'ANC check-up 4',

  // Td in pregnancy (VIS-2.2 / IMM-4.1)
  'Td-1': 'Td in pregnancy (Td-1)',
  'Td-2': 'Td in pregnancy (Td-2)',
  'Td-BST': 'Td booster in pregnancy',

  // High-risk pregnancy follow-up (VIS-2.3)
  'HRP-followup': 'High-risk pregnancy follow-up',

  // Newborn HBNC visit days (HBNC-1.1 / VIS-4.1)
  'HBNC-D1': 'HBNC home visit (Day 1)',
  'HBNC-D3': 'HBNC home visit (Day 3)',
  'HBNC-D7': 'HBNC home visit (Day 7)',
  'HBNC-D14': 'HBNC home visit (Day 14)',
  'HBNC-D21': 'HBNC home visit (Day 21)',
  'HBNC-D28': 'HBNC home visit (Day 28)',
  'HBNC-D42': 'HBNC home visit (Day 42)',

  // Child MUAC nutrition check (VIS-5.2 / NUT-1.1)
  'MUAC-check': 'MUAC check',

  // NCD follow-up (VIS-5.3 / NCD-2.1)
  'BP-followup': 'BP follow-up',
  'Sugar-followup': 'Blood sugar follow-up',

  // Immunisation schedule (IMM-2.1..2.5 / VIS-3.1)
  BCG: 'BCG vaccine at birth',
  'HepB-0': 'Hepatitis B birth dose',
  'OPV-0': 'OPV-0 birth dose',
  'OPV-1': 'OPV-1 vaccine',
  'OPV-2': 'OPV-2 vaccine',
  'OPV-3': 'OPV-3 vaccine',
  'OPV-B': 'OPV booster',
  'Penta-1': 'Pentavalent dose 1',
  'Penta-2': 'Pentavalent dose 2',
  'Penta-3': 'Pentavalent dose 3',
  'RVV-1': 'Rotavirus dose 1',
  'RVV-2': 'Rotavirus dose 2',
  'RVV-3': 'Rotavirus dose 3',
  'fIPV-1': 'Fractional IPV dose 1',
  'fIPV-2': 'Fractional IPV dose 2',
  'fIPV-3': 'Fractional IPV dose 3',
  'PCV-1': 'PCV dose 1',
  'PCV-2': 'PCV dose 2',
  'PCV-B': 'PCV booster',
  'MR-1': 'Measles-rubella dose 1',
  'MR-2': 'Measles-rubella dose 2',
  'DPT-B1': 'DPT booster-1',
  'DPT-B2': 'DPT booster-2',
};

export function formatVisitName(dueItemCode: string): string {
  const trimmed = String(dueItemCode ?? '').trim();
  if (!trimmed) return '';
  if (trimmed in PROTOCOL_VISIT_NAMES) {
    return PROTOCOL_VISIT_NAMES[trimmed];
  }
  const hbncMatch = /^HBNC-D(\d+)$/i.exec(trimmed);
  if (hbncMatch) {
    return `HBNC home visit (Day ${hbncMatch[1]})`;
  }
  return trimmed;
}

export function buildWhyVisitSentence(visit: VisitItemOut): string {
  const parts: string[] = [];
  if (visit.is_high_risk) {
    parts.push('Marked high-risk under the visit protocol');
  } else {
    parts.push('Scheduled under the routine visit plan');
  }

  const opDate = getOperationalDateIso();
  if (visit.completed_at) {
    parts.push('and already marked done');
  } else if (visit.status === 'overdue') {
    parts.push(visit.due_date ? `and overdue ${formatSince(visit.due_date)}` : 'and overdue');
  } else if (visit.status === 'due_today') {
    parts.push(
      visit.due_date && visit.due_date < opDate
        ? `and due now ${formatSince(visit.due_date)}`
        : 'and due now',
    );
  } else {
    parts.push('and coming up this week');
  }

  return `${parts.join(' ')}.`;
}
