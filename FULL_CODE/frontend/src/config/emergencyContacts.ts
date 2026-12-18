/**
 * Central Emergency & Hospital Contact Configuration for MedShield.
 *
 * Configure via build-time VITE_HOSPITAL_PHONE or runtime localStorage
 * ('medshield_hospital_phone'). Never hardcode a real mobile number or
 * default to 108 for hospital calls.
 */

export const HOSPITAL_PHONE_STORAGE_KEY = 'medshield_hospital_phone';
export const HOSPITAL_PHONE_MISSING_LABEL = 'Set the hospital number in Settings';
export const SAMPLE_HOSPITAL_LABEL = 'Chandrapuri District Hospital';

export function normalizeDialablePhone(raw: string): string {
  return (raw || '').replace(/[^\d+]/g, '').trim();
}

export function getConfiguredHospitalPhone(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = normalizeDialablePhone(window.localStorage.getItem(HOSPITAL_PHONE_STORAGE_KEY) || '');
      if (saved) return saved;
    }
  } catch {
    // Ignore storage access errors in SSR/restricted WebViews
  }
  const envVal = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_HOSPITAL_PHONE;
  return normalizeDialablePhone(envVal || '');
}

export function setConfiguredHospitalPhone(phone: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = normalizeDialablePhone(phone);
      if (clean) {
        window.localStorage.setItem(HOSPITAL_PHONE_STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(HOSPITAL_PHONE_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export const SAMPLE_HOSPITAL_PHONE = '';
export const SAMPLE_EMERGENCY_SMS_RECIPIENT = '';
