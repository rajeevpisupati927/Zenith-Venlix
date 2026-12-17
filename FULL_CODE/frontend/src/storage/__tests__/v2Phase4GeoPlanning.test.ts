import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildPrioritySafeRouteSequence,
  clusterVerifiedHouseholds,
  haversineDistanceKm,
  validateCoordinates,
} from '../../utils/geospatial';
import { HouseholdLocationOut } from '../../types/domain';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import {
  createInMemoryTestDatabase,
  reopenInMemoryTestDatabase,
} from '../sqliteDriver';
import { OfflineSyncEngine } from '../syncEngine';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('MedShield V2 Phase 4: Offline Geographic Household Planning', () => {
  it('validates coordinates, rejects (0,0) Null Island, computes Haversine straight-line km, and preserves clinical P1 > P2 > P3 order', () => {
    expect(validateCoordinates({ latitude: 0, longitude: 0 }).valid).toBe(false);
    expect(validateCoordinates({ latitude: 91, longitude: 80 }).valid).toBe(false);
    expect(validateCoordinates({ latitude: 25.4358, longitude: 81.8463, accuracy_m: -5 }).valid).toBe(false);
    expect(validateCoordinates({ latitude: 25.4358, longitude: 81.8463, accuracy_m: 12.5 }).valid).toBe(true);

    // Known geodesic distance sanity: ~1 km north (1 deg lat ~ 111.195 km -> 0.009 deg ~ 1.00 km)
    const dKm = haversineDistanceKm(25.0, 81.0, 25.009, 81.0);
    expect(dKm).toBeGreaterThan(0.95);
    expect(dKm).toBeLessThan(1.05);

    const synthetic: HouseholdLocationOut[] = [
      {
        household_id: 'HH-P3-CLOSE',
        village: 'V1',
        highest_priority: 3,
        due_items_count: 1,
        latitude: 25.0005,
        longitude: 81.0005,
        accuracy_m: 10,
        captured_at: '2026-10-26T08:00:00Z',
        capture_source: 'device_gps',
        verification_status: 'VERIFIED',
        captured_by: 'A1',
        verified_by: 'A1',
        verified_at: '2026-10-26T08:00:00Z',
        device_ref: 'android-gnss',
        correction_reason: null,
        version: 1,
        updated_at: '2026-10-26T08:00:00Z',
        sync_status: 'local_only',
      },
      {
        household_id: 'HH-P1-FAR',
        village: 'V2',
        highest_priority: 1,
        due_items_count: 2,
        latitude: 25.03,
        longitude: 81.03,
        accuracy_m: 12,
        captured_at: '2026-10-26T08:00:00Z',
        capture_source: 'device_gps',
        verification_status: 'VERIFIED',
        captured_by: 'A1',
        verified_by: 'A1',
        verified_at: '2026-10-26T08:00:00Z',
        device_ref: 'android-gnss',
        correction_reason: null,
        version: 1,
        updated_at: '2026-10-26T08:00:00Z',
        sync_status: 'local_only',
      },
      {
        household_id: 'HH-MISSING',
        village: 'V1',
        highest_priority: 1,
        due_items_count: 1,
        latitude: null,
        longitude: null,
        accuracy_m: null,
        captured_at: null,
        capture_source: null,
        verification_status: 'LOCATION_MISSING',
        captured_by: null,
        verified_by: null,
        verified_at: null,
        device_ref: null,
        correction_reason: null,
        version: 1,
        updated_at: null,
        sync_status: 'local_only',
      },
      {
        household_id: 'HH-P2-MID',
        village: 'V1',
        highest_priority: 2,
        due_items_count: 1,
        latitude: 25.002,
        longitude: 81.002,
        accuracy_m: 15,
        captured_at: '2026-10-26T08:00:00Z',
        capture_source: 'device_gps',
        verification_status: 'VERIFIED',
        captured_by: 'A1',
        verified_by: 'A1',
        verified_at: '2026-10-26T08:00:00Z',
        device_ref: 'android-gnss',
        correction_reason: null,
        version: 1,
        updated_at: '2026-10-26T08:00:00Z',
        sync_status: 'local_only',
      },
    ];

    const grouped = clusterVerifiedHouseholds(synthetic, 1.0);
    expect(grouped.unverifiedOrMissingIds).toEqual(['HH-MISSING']);
    // HH-P3-CLOSE and HH-P2-MID (~0.22 km apart) cluster together; HH-P1-FAR (~4.4 km away) forms cluster 2
    expect(grouped.clusters).toHaveLength(2);

    // Even when starting next to HH-P3-CLOSE, P1 MUST come before P2 which MUST come before P3
    const route = buildPrioritySafeRouteSequence({
      households: synthetic,
      startLat: 25.0004,
      startLng: 81.0004,
    });
    expect(route.stops.map((s) => s.household_id)).toEqual([
      'HH-P1-FAR',
      'HH-P2-MID',
      'HH-P3-CLOSE',
    ]);
    expect(route.excludedHouseholdIds).toEqual(['HH-MISSING']);
  });

  it.skipIf(!HAS_PACKAGE)(
    'persists GPS capture, manual correction/verification, geo groups, priority-safe routes across reopen, preserves VIS priorities, and syncs',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const ashaId = pkg.ashas[0].asha_id;
      const visitsBefore = await dataSvc.getVisitList(ashaId);

      // Pick 3 real households belonging to ASHA-0 (trying to cover distinct priorities)
      const locsBefore = await dataSvc.getHouseholdLocations({ ashaId });
      expect(locsBefore.length).toBeGreaterThanOrEqual(3);
      // Every household without coordinates starts strictly as LOCATION_MISSING
      expect(locsBefore.every((l) => l.verification_status === 'LOCATION_MISSING')).toBe(true);

      const hA = locsBefore.find((l) => l.highest_priority === 3) ?? locsBefore[0];
      const hB = locsBefore.find((l) => l.highest_priority === 1 && l.household_id !== hA.household_id) ?? locsBefore[1];
      const hC = locsBefore.find((l) => l.household_id !== hA.household_id && l.household_id !== hB.household_id)!;

      // Unauthorized ASHA rejected
      const otherAsha = pkg.ashas.find((a) => a.asha_id !== ashaId)!;
      await expect(
        dataSvc.upsertHouseholdLocation({
          householdId: hA.household_id,
          ashaId: otherAsha.asha_id,
          latitude: 25.435,
          longitude: 81.846,
          accuracyM: 8,
          captureSource: 'device_gps',
        }),
      ).rejects.toThrow(/not assigned/i);

      // Manual correction without reason rejected
      await expect(
        dataSvc.upsertHouseholdLocation({
          householdId: hA.household_id,
          ashaId,
          latitude: 25.435,
          longitude: 81.846,
          accuracyM: null,
          captureSource: 'manual_correction',
          correctionReason: '',
        }),
      ).rejects.toThrow(/reason/i);

      // Capture GPS as UNVERIFIED -> verify explicitly -> persists audit trail
      const capturedA = await dataSvc.upsertHouseholdLocation({
        householdId: hA.household_id,
        ashaId,
        latitude: 25.401,
        longitude: 81.801,
        accuracyM: 9.2,
        captureSource: 'device_gps',
        deviceRef: 'moto_g64_5G',
      });
      expect(capturedA.verification_status).toBe('UNVERIFIED');

      const verifiedA = await dataSvc.verifyHouseholdLocation({
        householdId: hA.household_id,
        ashaId,
        decision: 'VERIFIED',
      });
      expect(verifiedA.verification_status).toBe('VERIFIED');
      expect(verifiedA.verified_by).toBe(ashaId);

      // Capture + verify hB (far) & hC (close to hA)
      await dataSvc.upsertHouseholdLocation({
        householdId: hB.household_id,
        ashaId,
        latitude: 25.46,
        longitude: 81.86,
        accuracyM: 11,
        captureSource: 'device_gps',
        verifyImmediately: true,
      });
      await dataSvc.upsertHouseholdLocation({
        householdId: hC.household_id,
        ashaId,
        latitude: 25.402,
        longitude: 81.802,
        accuracyM: 14,
        captureSource: 'manual_entry',
        correctionReason: 'Captured near hamlet well',
        verifyImmediately: true,
      });

      const auditA = await dataSvc.getHouseholdLocationAudit(hA.household_id);
      expect(auditA.map((a) => a.action)).toEqual(['VERIFIED', 'CAPTURED_GPS']);

      // Geographic grouping & manual group move
      const grpRes = await dataSvc.generateAndSaveGeoGroups({ ashaId, radiusKm: 1.0 });
      expect(grpRes.groups.length).toBe(2);
      expect(grpRes.excludedHouseholdIds.length).toBe(locsBefore.length - 3);

      const g0 = grpRes.groups[0];
      const g1 = grpRes.groups[1];
      const movedId = g1.member_household_ids[0];
      const afterMove = await dataSvc.moveHouseholdToGeoGroup({
        ashaId,
        targetGroupId: g0.group_id,
        householdId: movedId,
      });
      expect(afterMove.find((g) => g.group_id === g0.group_id)?.member_household_ids).toContain(movedId);

      // Route creation, manual stop reordering, stop visited, reopen persistence
      const createdRoute = await dataSvc.createPrioritySafeRoutePlan({
        ashaId,
        startLat: 25.4005,
        startLng: 81.8005,
      });
      expect(createdRoute.clinical_tier_enforced).toBe(true);
      expect(createdRoute.distance_kind).toBe('straight_line_haversine');
      expect(createdRoute.stops).toHaveLength(3);

      const reversedIds = [...createdRoute.stops].reverse().map((s) => s.stop_id);
      const reordered = await dataSvc.reorderRouteStops({
        routeId: createdRoute.route_id,
        ashaId,
        orderedStopIds: reversedIds,
      });
      expect(reordered.stops.map((s) => s.stop_id)).toEqual(reversedIds);

      await dataSvc.updateRouteStopStatus({
        routeId: createdRoute.route_id,
        stopId: reordered.stops[0].stop_id,
        ashaId,
        visitStatus: 'VISITED',
        notes: 'Completed check',
      });

      const reopenedDb = await reopenInMemoryTestDatabase(db);
      const reopenedSvc = new OfflineSqliteDataService(reopenedDb, () => '2026-10-26');
      const routesAfterRestart = await reopenedSvc.getRoutePlans(ashaId);
      expect(routesAfterRestart).toHaveLength(1);
      expect(routesAfterRestart[0].stops[0].visit_status).toBe('VISITED');
      expect(routesAfterRestart[0].stops.map((s) => s.stop_id)).toEqual(reversedIds);

      // VIS clinical priorities untouched
      const visitsAfter = await reopenedSvc.getVisitList(ashaId);
      expect(visitsAfter.total_items).toBe(visitsBefore.total_items);
      expect(visitsAfter.summary_by_priority).toEqual(visitsBefore.summary_by_priority);

      // Offline-first sync queue includes Phase 4 ops and syncs cleanly with server ack
      const syncEngine = new OfflineSyncEngine();
      const summaryBeforeSync = await syncEngine.getStatusSummary(ashaId, reopenedDb);
      expect(summaryBeforeSync.pending).toBeGreaterThanOrEqual(3);

      const syncOut = await syncEngine.syncNow({
        ashaId,
        ashaName: pkg.ashas[0].asha_name,
        baseUrl: 'https://sync.example.org',
        db: reopenedDb,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: (async (url: RequestInfo | URL, init?: RequestInit) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-p4' }), { status: 200 });
          }
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          return new Response(
            JSON.stringify({
              server_time: '2026-10-26T16:00:00Z',
              asha_id: ashaId,
              total_received: body.operations.length,
              accepted_count: body.operations.length,
              duplicate_count: 0,
              conflict_count: 0,
              rejected_count: 0,
              receipts: body.operations.map((op) => ({
                operation_id: op.operation_id,
                operation_type: op.operation_type,
                entity_key: op.entity_key,
                status: 'accepted',
                server_ack_id: `ACK-${op.operation_id}`,
              })),
            }),
            { status: 200 },
          );
        }) as typeof fetch,
      });

      expect(syncOut.summary.pending).toBe(0);
      expect(syncOut.summary.synced).toBeGreaterThanOrEqual(3);

      await db.close();
      await reopenedDb.close();
    },
    20_000,
  );
});
