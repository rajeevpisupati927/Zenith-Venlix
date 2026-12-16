import { EscalationAlertItem, RefusalCardData } from '../../types/domain';

/**
 * Development-only preview fixtures for Escalation Alerts & Refusal Cards.
 * No escalation or refusal rules are computed on the frontend; these exist
 * solely to exercise UI states while the AI/Escalation backend is pending.
 */
export const DEV_ESCALATION_ALERTS: EscalationAlertItem[] = [
  {
    id: 'DEV-ESC-001',
    severity: 'critical',
    title: 'High-Risk Pregnancy Follow-up Due (Dev Preview)',
    description:
      'Sample UI preview alert linked to high-risk pregnancy visit record (last ANC BP 142/92, Hb 8.4 g/dL). Refer to ANM / Medical Officer per local escalation protocol.',
    status: 'open',
    source_section: 'VIS-2.3',
    member_id: 'M-2ANJ8P1D',
    member_name: 'Rekha Kumari',
    household_id: 'HH-008MLZ',
    village: 'Amrapur',
    trigger_source: 'Development Fixture (Backend Escalation API Pending)',
    recommended_action: 'Escalate to ANM / PHC Medical Officer for immediate clinical review.',
    recorded_at: '2026-10-26T08:30:00',
    isDevelopmentFixture: true,
  },
  {
    id: 'DEV-ESC-002',
    severity: 'high',
    title: 'Low MUAC Overdue Screening (Dev Preview)',
    description:
      'Sample UI preview alert for overdue MUAC follow-up (previous MUAC 11.4 cm). Backend danger-sign escalation integration is pending.',
    status: 'open',
    source_section: 'VIS-5.2',
    member_id: 'M-9HOQGUM5',
    member_name: 'Mukesh Gupta',
    household_id: 'HH-J7KSQI',
    village: 'Amrapur',
    trigger_source: 'Development Fixture (Backend Escalation API Pending)',
    recommended_action: 'Verify child condition during home visit and coordinate NRC/MO referral if indicated.',
    recorded_at: '2026-10-26T08:15:00',
    isDevelopmentFixture: true,
  },
  {
    id: 'DEV-ESC-003',
    severity: 'moderate',
    title: 'Elevated Blood Sugar Follow-up (Dev Preview)',
    description:
      'Sample UI preview alert for overdue NCD sugar follow-up (last RBS 268 mg/dL).',
    status: 'acknowledged',
    source_section: 'VIS-6.1',
    member_id: 'M-0VOH6K5B',
    member_name: 'Ramesh Prasad',
    household_id: 'HH-BT204A',
    village: 'Belwadi Tola',
    trigger_source: 'Development Fixture (Backend Escalation API Pending)',
    recommended_action: 'Schedule priority NCD check and advise Medical Officer review.',
    recorded_at: '2026-10-25T17:40:00',
    isDevelopmentFixture: true,
  },
];

export const DEV_REFUSAL_EXAMPLES: RefusalCardData[] = [
  {
    id: 'DEV-REF-001',
    query_text: 'Sample UI preview: Medication dosage inquiry',
    reason_label: 'Out of Scope — Prescribing / Dosage',
    message:
      'Prescription medication dosages and drug changes are outside ASHA protocol scope. Please redirect to a qualified Medical Officer or ANM.',
    redirect_to: 'PHC Medical Officer / Supervising ANM',
    cited_section_ids: ['SCP-1.1'],
    timestamp: '2026-10-26T09:00:00',
    extra_fields: {
      source: 'Development UI Preview',
      backend_status: 'Awaiting Akhil POST /v1/ask',
    },
    isDevelopmentFixture: true,
  },
];
