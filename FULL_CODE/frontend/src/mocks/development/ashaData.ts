import { AshaOut, DataHealthOut } from '../../types/domain';

export const DEV_REFERENCE_DATE = '2026-10-26';

export const DEV_ASHAS: AshaOut[] = [
  {
    asha_id: 'ASHA-096P',
    asha_name: 'Sunaina Devi (Dev Fixture)',
    villages: ['Amrapur', 'Belwadi Tola'],
    households_count: 4,
    members_count: 14,
  },
  {
    asha_id: 'ASHA-KQXR',
    asha_name: 'Malti Devi (Dev Fixture)',
    villages: ['Navagaon Khurd', 'Sitapahari'],
    households_count: 2,
    members_count: 6,
  },
];

export const DEV_HEALTH: DataHealthOut = {
  status: 'ok',
  service: 'swasthya-saathi-dev-fixture',
  reference_date: DEV_REFERENCE_DATE,
  offline: true,
  synthetic_data_only: true,
  counts: {
    ashas: DEV_ASHAS.length,
    households: 6,
    members: 20,
    visit_list_items: 9,
  },
};
