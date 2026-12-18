/**
 * Six static village-specific emergency messages and authoritative ASHA-to-village mapping
 * derived from data/ashas.csv and data/households.csv.
 *
 * - 100% offline, zero AI inference, zero network calls.
 * - Multi-village ASHAs (e.g. ASHA-KQXR -> Navagaon Khurd & Sitapahari) require
 *   household context or explicit user confirmation; never picks a random or default village.
 */

export const CHANDRAPURI_VILLAGES = [
  'Amrapur',
  'Belwadi Tola',
  'Kesarganj',
  'Dhanpura',
  'Navagaon Khurd',
  'Sitapahari',
] as const;

export type ChandrapuriVillage = (typeof CHANDRAPURI_VILLAGES)[number];

export const VILLAGE_EMERGENCY_MESSAGES: Record<ChandrapuriVillage, string> = {
  Amrapur: "It's an emergency in Amrapur village. Immediate assistance is required.",
  'Belwadi Tola': "It's an emergency in Belwadi Tola village. Immediate assistance is required.",
  Kesarganj: "It's an emergency in Kesarganj village. Immediate assistance is required.",
  Dhanpura: "It's an emergency in Dhanpura village. Immediate assistance is required.",
  'Navagaon Khurd': "It's an emergency in Navagaon Khurd village. Immediate assistance is required.",
  Sitapahari: "It's an emergency in Sitapahari village. Immediate assistance is required.",
};

/**
 * Authoritative mapping from data/ashas.csv & data/households.csv.
 * Note: ASHA-KQXR (Malti Devi) covers TWO villages (Navagaon Khurd and Sitapahari).
 */
export const ASHA_ASSIGNED_VILLAGES: Record<string, readonly ChandrapuriVillage[]> = {
  'ASHA-096P': ['Amrapur'],
  'ASHA-RRR5': ['Belwadi Tola'],
  'ASHA-YFK5': ['Kesarganj'],
  'ASHA-L9R8': ['Dhanpura'],
  'ASHA-KQXR': ['Navagaon Khurd', 'Sitapahari'],
};

const VILLAGE_PERSIST_KEY_PREFIX = 'swasthya_saathi_confirmed_village_v1_';

export function normalizeVillageName(raw?: string | null): ChandrapuriVillage | null {
  const cleaned = (raw || '').trim().toLowerCase();
  if (!cleaned) return null;
  for (const v of CHANDRAPURI_VILLAGES) {
    if (v.toLowerCase() === cleaned) {
      return v;
    }
  }
  return null;
}

export function getAssignedVillagesForAsha(
  ashaId?: string | null,
  sessionVillages?: readonly string[],
): ChandrapuriVillage[] {
  const normId = (ashaId || '').trim().toUpperCase();
  if (normId && ASHA_ASSIGNED_VILLAGES[normId]) {
    return [...ASHA_ASSIGNED_VILLAGES[normId]];
  }
  if (Array.isArray(sessionVillages) && sessionVillages.length > 0) {
    const valid = sessionVillages
      .map((v) => normalizeVillageName(v))
      .filter((v): v is ChandrapuriVillage => v !== null);
    if (valid.length > 0) {
      return Array.from(new Set(valid));
    }
  }
  return [];
}

export function getPersistedConfirmedVillage(ashaId?: string | null): ChandrapuriVillage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const key = `${VILLAGE_PERSIST_KEY_PREFIX}${(ashaId || 'default').trim().toUpperCase()}`;
    return normalizeVillageName(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function persistConfirmedVillage(ashaId: string | null | undefined, village: ChandrapuriVillage): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = `${VILLAGE_PERSIST_KEY_PREFIX}${(ashaId || 'default').trim().toUpperCase()}`;
    window.localStorage.setItem(key, village);
  } catch {
    // Ignore storage errors
  }
}

export function clearPersistedConfirmedVillage(ashaId?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = `${VILLAGE_PERSIST_KEY_PREFIX}${(ashaId || 'default').trim().toUpperCase()}`;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export interface VillageResolutionResult {
  resolved: boolean;
  village: ChandrapuriVillage | null;
  message: string | null;
  candidateVillages: ChandrapuriVillage[];
  requiresConfirmation: boolean;
  errorReason: string | null;
}

/**
 * Resolve the ASHA's emergency village deterministically without guessing or defaulting.
 * Priority:
 * 1. Explicit emergency household village (if valid)
 * 2. Previously user-confirmed persisted village for this ASHA (if valid among assigned villages)
 * 3. Single assigned village for this ASHA (ASHA-096P, ASHA-RRR5, ASHA-YFK5, ASHA-L9R8)
 * 4. Multi-village or unknown -> requiresConfirmation=true, resolved=false
 */
export function resolveEmergencyVillageAndMessage(params: {
  ashaId?: string | null;
  sessionVillages?: readonly string[];
  householdVillage?: string | null;
  confirmedVillage?: string | null;
}): VillageResolutionResult {
  const assigned = getAssignedVillagesForAsha(params.ashaId, params.sessionVillages);

  const fromHousehold = normalizeVillageName(params.householdVillage);
  if (fromHousehold) {
    return {
      resolved: true,
      village: fromHousehold,
      message: VILLAGE_EMERGENCY_MESSAGES[fromHousehold],
      candidateVillages: assigned.length > 0 ? assigned : [fromHousehold],
      requiresConfirmation: false,
      errorReason: null,
    };
  }

  const explicitConfirmed = normalizeVillageName(params.confirmedVillage);
  if (explicitConfirmed && (assigned.length === 0 || assigned.includes(explicitConfirmed))) {
    return {
      resolved: true,
      village: explicitConfirmed,
      message: VILLAGE_EMERGENCY_MESSAGES[explicitConfirmed],
      candidateVillages: assigned.length > 0 ? assigned : [...CHANDRAPURI_VILLAGES],
      requiresConfirmation: false,
      errorReason: null,
    };
  }

  const persisted = getPersistedConfirmedVillage(params.ashaId);
  if (persisted && (assigned.length === 0 || assigned.includes(persisted))) {
    return {
      resolved: true,
      village: persisted,
      message: VILLAGE_EMERGENCY_MESSAGES[persisted],
      candidateVillages: assigned.length > 0 ? assigned : [...CHANDRAPURI_VILLAGES],
      requiresConfirmation: false,
      errorReason: null,
    };
  }

  if (assigned.length === 1) {
    const only = assigned[0];
    return {
      resolved: true,
      village: only,
      message: VILLAGE_EMERGENCY_MESSAGES[only],
      candidateVillages: [only],
      requiresConfirmation: false,
      errorReason: null,
    };
  }

  if (assigned.length > 1) {
    return {
      resolved: false,
      village: null,
      message: null,
      candidateVillages: assigned,
      requiresConfirmation: true,
      errorReason: `Multiple villages assigned (${assigned.join(', ')}). Select and confirm the emergency village before calling.`,
    };
  }

  return {
    resolved: false,
    village: null,
    message: null,
    candidateVillages: [...CHANDRAPURI_VILLAGES],
    requiresConfirmation: true,
    errorReason: 'Village could not be determined from ASHA profile. Please select and confirm the village.',
  };
}
