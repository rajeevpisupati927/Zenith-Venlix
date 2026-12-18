/**
 * Central Emergency & Hospital Contact Configuration for MedShield.
 *
 * Replace SAMPLE_HOSPITAL_PHONE and SAMPLE_HOSPITAL_LABEL with the facility's
 * production contact number before field deployment.
 */

export const SAMPLE_HOSPITAL_PHONE = '6304088189';
export const SAMPLE_HOSPITAL_LABEL = 'Chandrapuri District Hospital (UNVERIFIED SAMPLE CONTACT)';
export const SAMPLE_EMERGENCY_SMS_RECIPIENT = SAMPLE_HOSPITAL_PHONE;

export function normalizeDialablePhone(raw: string): string {
  return (raw || '').replace(/[^\d+]/g, '').trim();
}
