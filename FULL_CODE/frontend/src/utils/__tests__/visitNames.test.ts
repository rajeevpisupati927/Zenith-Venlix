import { describe, expect, it } from 'vitest';
import { buildWhyVisitSentence, formatVisitName } from '../visitNames';

describe('visitNames protocol mapping', () => {
  it('maps protocol visit codes to human names and falls back to unknown codes', () => {
    expect(formatVisitName('HBNC-D7')).toBe('HBNC home visit (Day 7)');
    expect(formatVisitName('HRP-followup')).toBe('High-risk pregnancy follow-up');
    expect(formatVisitName('Sugar-followup')).toBe('Blood sugar follow-up');
    expect(formatVisitName('ANC-2')).toBe('ANC check-up 2');
    expect(formatVisitName('MUAC-check')).toBe('MUAC check');
    expect(formatVisitName('BP-followup')).toBe('BP follow-up');
    expect(formatVisitName('CUSTOM-XYZ')).toBe('CUSTOM-XYZ');
  });

  it('builds a factual single-sentence explanation strictly from existing visit fields', () => {
    const sentence = buildWhyVisitSentence({
      member_id: 'M1',
      member_name: 'Sita',
      household_id: 'HH1',
      house_no: '12',
      village: 'Belwadi Tola',
      asha_id: 'A1',
      due_item: 'BP-followup',
      priority: 1,
      status: 'overdue',
      due_date: '2026-10-19',
      is_high_risk: true,
      source_section: 'VIS-5.3',
      rule_id: 'VIS-5.3:BP-followup',
    });
    expect(sentence).toBe('Marked high-risk under the visit protocol and overdue since 19 Oct.');
  });
});
