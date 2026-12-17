import { HouseholdLocationOut, VisitPriority } from '../types/domain';

export const EARTH_RADIUS_KM = 6371.0;

/**
 * Validates WGS84 latitude, longitude, and optional GPS accuracy in metres.
 * Rejects (0, 0) Null Island defaults, non-finite numbers, and impossible coordinates.
 */
export function validateCoordinates(params: {
  latitude: number;
  longitude: number;
  accuracy_m?: number | null;
}): { valid: boolean; reason?: string } {
  const { latitude, longitude, accuracy_m } = params;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { valid: false, reason: 'Latitude and longitude must be finite numbers.' };
  }
  if (latitude < -90 || latitude > 90) {
    return { valid: false, reason: 'Latitude must be between -90 and +90 degrees.' };
  }
  if (longitude < -180 || longitude > 180) {
    return { valid: false, reason: 'Longitude must be between -180 and +180 degrees.' };
  }
  if (Math.abs(latitude) < 1e-6 && Math.abs(longitude) < 1e-6) {
    return {
      valid: false,
      reason: 'Null Island (0, 0) is rejected to prevent placeholder/fabricated coordinates.',
    };
  }
  if (accuracy_m !== undefined && accuracy_m !== null) {
    if (!Number.isFinite(accuracy_m) || accuracy_m < 0 || accuracy_m > 10000) {
      return { valid: false, reason: 'GPS accuracy must be between 0 and 10,000 metres.' };
    }
  }
  return { valid: true };
}

/**
 * Computes straight-line geodesic distance in kilometres using the Haversine formula
 * on a spherical Earth approximation (R = 6,371.0 km).
 * Strictly represents straight-line air distance, NOT road-network driving distance.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const a =
    sinLat * sinLat + Math.cos(rLat1) * Math.cos(rLat2) * sinLon * sinLon;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(EARTH_RADIUS_KM * c * 1000) / 1000;
}

export interface SpatialPoint {
  household_id: string;
  village: string;
  latitude: number;
  longitude: number;
  highest_priority: VisitPriority | null;
  due_items_count: number;
}

export interface ComputedGeoCluster {
  cluster_index: number;
  suggested_name: string;
  household_ids: string[];
  centroid_lat: number;
  centroid_lng: number;
}

/**
 * Deterministic single-linkage / connected-components geographic clustering strictly
 * over VERIFIED household coordinates. Households without verified coordinates are excluded.
 */
export function clusterVerifiedHouseholds(
  locations: HouseholdLocationOut[],
  maxRadiusKm: number,
): {
  clusters: ComputedGeoCluster[];
  unverifiedOrMissingIds: string[];
} {
  if (!Number.isFinite(maxRadiusKm) || maxRadiusKm <= 0) {
    throw new Error('Grouping distance must be greater than 0 km.');
  }

  const verified: HouseholdLocationOut[] = [];
  const unverifiedOrMissingIds: string[] = [];

  for (const loc of locations) {
    if (
      loc.verification_status === 'VERIFIED' &&
      loc.latitude !== null &&
      loc.longitude !== null &&
      validateCoordinates({ latitude: loc.latitude, longitude: loc.longitude }).valid
    ) {
      verified.push(loc);
    } else {
      unverifiedOrMissingIds.push(loc.household_id);
    }
  }

  verified.sort((a, b) => a.household_id.localeCompare(b.household_id));
  const visited = new Set<string>();
  const clusters: ComputedGeoCluster[] = [];

  for (const seed of verified) {
    if (visited.has(seed.household_id)) continue;
    const queue: HouseholdLocationOut[] = [seed];
    const component: HouseholdLocationOut[] = [];
    visited.add(seed.household_id);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      component.push(curr);
      for (const cand of verified) {
        if (visited.has(cand.household_id)) continue;
        const dist = haversineDistanceKm(
          curr.latitude!,
          curr.longitude!,
          cand.latitude!,
          cand.longitude!,
        );
        if (dist <= maxRadiusKm) {
          visited.add(cand.household_id);
          queue.push(cand);
        }
      }
    }

    component.sort((a, b) => a.household_id.localeCompare(b.household_id));
    const centroidLat =
      Math.round(
        (component.reduce((acc, h) => acc + h.latitude!, 0) / component.length) * 1e6,
      ) / 1e6;
    const centroidLng =
      Math.round(
        (component.reduce((acc, h) => acc + h.longitude!, 0) / component.length) * 1e6,
      ) / 1e6;

    const villageCounts = new Map<string, number>();
    for (const h of component) {
      const v = h.village?.trim() || 'Cluster';
      villageCounts.set(v, (villageCounts.get(v) ?? 0) + 1);
    }
    const topVillage =
      Array.from(villageCounts.entries()).sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      )[0]?.[0] ?? 'Cluster';

    const idx = clusters.length + 1;
    clusters.push({
      cluster_index: idx,
      suggested_name: `${topVillage} Group ${idx}`,
      household_ids: component.map((c) => c.household_id),
      centroid_lat: centroidLat,
      centroid_lng: centroidLng,
    });
  }

  return { clusters, unverifiedOrMissingIds };
}

export interface PlannedStopSeed {
  household_id: string;
  highest_priority_snapshot: VisitPriority | null;
  due_count_snapshot: number;
  straight_line_from_prev_km: number;
}

function priorityRank(p: VisitPriority | null | undefined): number {
  if (p === 1) return 1;
  if (p === 2) return 2;
  if (p === 3) return 3;
  return 4;
}

/**
 * Generates an offline visit sequence over VERIFIED households using straight-line
 * Haversine distances while STRICTLY preserving clinical priority tiers:
 *   All active P1 -> All active P2 -> All active P3 -> No-due households.
 * Within each clinical tier, stops are ordered via deterministic nearest-neighbor.
 * Geographic optimization NEVER demotes or delays a higher-priority household.
 */
export function buildPrioritySafeRouteSequence(params: {
  households: HouseholdLocationOut[];
  startLat?: number | null;
  startLng?: number | null;
}): {
  stops: PlannedStopSeed[];
  totalStraightLineKm: number;
  excludedHouseholdIds: string[];
} {
  const verified: HouseholdLocationOut[] = [];
  const excludedHouseholdIds: string[] = [];

  for (const h of params.households) {
    if (
      h.verification_status === 'VERIFIED' &&
      h.latitude !== null &&
      h.longitude !== null &&
      validateCoordinates({ latitude: h.latitude, longitude: h.longitude }).valid
    ) {
      verified.push(h);
    } else {
      excludedHouseholdIds.push(h.household_id);
    }
  }

  const buckets = new Map<number, HouseholdLocationOut[]>([
    [1, []],
    [2, []],
    [3, []],
    [4, []],
  ]);

  for (const h of verified) {
    const rank = priorityRank(h.highest_priority);
    buckets.get(rank)!.push(h);
  }

  let curLat: number | null =
    params.startLat !== undefined && params.startLat !== null && Number.isFinite(params.startLat)
      ? params.startLat
      : null;
  let curLng: number | null =
    params.startLng !== undefined && params.startLng !== null && Number.isFinite(params.startLng)
      ? params.startLng
      : null;

  const stops: PlannedStopSeed[] = [];
  let totalKm = 0;

  for (const tier of [1, 2, 3, 4]) {
    const remaining = [...buckets.get(tier)!].sort((a, b) =>
      a.household_id.localeCompare(b.household_id),
    );
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestDist = 0;
      if (curLat !== null && curLng !== null) {
        bestDist = Infinity;
        for (let i = 0; i < remaining.length; i += 1) {
          const cand = remaining[i];
          const d = haversineDistanceKm(curLat, curLng, cand.latitude!, cand.longitude!);
          if (
            d < bestDist - 1e-9 ||
            (Math.abs(d - bestDist) <= 1e-9 &&
              cand.household_id.localeCompare(remaining[bestIdx].household_id) < 0)
          ) {
            bestDist = d;
            bestIdx = i;
          }
        }
      }
      const chosen = remaining.splice(bestIdx, 1)[0];
      const legKm =
        curLat !== null && curLng !== null
          ? haversineDistanceKm(curLat, curLng, chosen.latitude!, chosen.longitude!)
          : 0;
      totalKm = Math.round((totalKm + legKm) * 1000) / 1000;
      stops.push({
        household_id: chosen.household_id,
        highest_priority_snapshot: chosen.highest_priority ?? null,
        due_count_snapshot: chosen.due_items_count ?? 0,
        straight_line_from_prev_km: legKm,
      });
      curLat = chosen.latitude!;
      curLng = chosen.longitude!;
    }
  }

  return { stops, totalStraightLineKm: totalKm, excludedHouseholdIds };
}

/**
 * Recomputes leg-by-leg straight-line distances after an explicit manual reorder.
 */
export function recalculateRouteDistances(
  orderedHouseholdIds: string[],
  locationById: Map<string, HouseholdLocationOut>,
  startLat?: number | null,
  startLng?: number | null,
): { legDistancesKm: number[]; totalKm: number } {
  let prevLat: number | null =
    startLat !== undefined && startLat !== null && Number.isFinite(startLat) ? startLat : null;
  let prevLng: number | null =
    startLng !== undefined && startLng !== null && Number.isFinite(startLng) ? startLng : null;
  const legDistancesKm: number[] = [];
  let totalKm = 0;

  for (const hhId of orderedHouseholdIds) {
    const loc = locationById.get(hhId);
    if (!loc || loc.latitude === null || loc.longitude === null) {
      legDistancesKm.push(0);
      continue;
    }
    const leg =
      prevLat !== null && prevLng !== null
        ? haversineDistanceKm(prevLat, prevLng, loc.latitude, loc.longitude)
        : 0;
    legDistancesKm.push(leg);
    totalKm = Math.round((totalKm + leg) * 1000) / 1000;
    prevLat = loc.latitude;
    prevLng = loc.longitude;
  }

  return { legDistancesKm, totalKm };
}
