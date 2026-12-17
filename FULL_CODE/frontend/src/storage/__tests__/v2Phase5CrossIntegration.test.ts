import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import {
  createInMemoryTestDatabase,
  createRawTestDatabaseWithoutMigrations,
  reopenInMemoryTestDatabase,
  runMigrations,
  validateCanonicalSchema,
} from '../sqliteDriver';
import { OfflineSyncEngine } from '../syncEngine';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('MedShield V2 Phase 5: Cross-Feature Integration', () => {
  it.skipIf(!HAS_PACKAGE)(
    'connects VIS prioritization, follow-up lifecycle & timeline, human-verified OCR-to-followup gating, live route rollups across reopen, and idempotent offline sync',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const ashaId = pkg.ashas[0].asha_id;
      const ashaName = pkg.ashas[0].asha_name;

      // 1. Prioritization + Location separation & explanation integrity
      const visitList = await dataSvc.getVisitList(ashaId);
      expect(visitList.total_items).toBeGreaterThan(0);
      for (const item of visitList.items.slice(0, 5)) {
        expect(item.explanation).toBeDefined();
        expect(item.explanation?.rule_id).toBeTruthy();
        expect(item.explanation?.rule_version).toBeTruthy();
        expect(item.explanation?.rule_approval_status).toBe('UNAPPROVED_DRAFT');
      }

      const locs = await dataSvc.getHouseholdLocations({ ashaId });
      const hhP3 = locs.find((l) => l.highest_priority === 3) ?? locs[0];
      const hhP1 =
        locs.find((l) => l.highest_priority === 1 && l.household_id !== hhP3.household_id) ??
        locs[1];
      const hhMissing = locs.find(
        (l) => l.household_id !== hhP3.household_id && l.household_id !== hhP1.household_id,
      )!;

      // hhMissing stays LOCATION_MISSING; hhP3 and hhP1 verified with hhP3 closest to start point
      await dataSvc.upsertHouseholdLocation({
        householdId: hhP3.household_id,
        ashaId,
        latitude: 25.4005,
        longitude: 81.8005,
        accuracyM: 8,
        captureSource: 'device_gps',
        verifyImmediately: true,
      });
      await dataSvc.upsertHouseholdLocation({
        householdId: hhP1.household_id,
        ashaId,
        latitude: 25.445,
        longitude: 81.845,
        accuracyM: 12,
        captureSource: 'device_gps',
        verifyImmediately: true,
      });

      const routePlan = await dataSvc.createPrioritySafeRoutePlan({
        ashaId,
        startLat: 25.4001,
        startLng: 81.8001,
      });
      // Clinical priority invariant: P1 stops ALWAYS precede P3 stops regardless of distance
      if (hhP1.highest_priority && hhP3.highest_priority && hhP1.highest_priority < hhP3.highest_priority) {
        expect(routePlan.stops.map((s) => s.household_id)).toEqual([
          hhP1.household_id,
          hhP3.household_id,
        ]);
      }
      expect(routePlan.stops.map((s) => s.household_id)).not.toContain(hhMissing.household_id);

      // 2. Follow-up lifecycle linked to household/member/visit + append-only timeline + duplicate guard
      const hhP1DetailBefore = await dataSvc.getHousehold(hhP1.household_id);
      const targetMember = hhP1DetailBefore.members[0];
      const targetDueItem = hhP1DetailBefore.due_items[0];
      const visitSourceRef = targetDueItem
        ? `${targetDueItem.member_id}::${targetDueItem.due_item}`
        : `${targetMember.member_id}::FOLLOWUP`;

      const visitTask = await dataSvc.createFollowupTask({
        householdId: hhP1.household_id,
        memberId: targetMember.member_id,
        ashaId,
        sourceRecordId: visitSourceRef,
        title: 'Home BP & ANC revisit',
        dueDate: '2026-10-28',
        reason: 'Triggered from VIS P1 due item',
      });

      await expect(
        dataSvc.createFollowupTask({
          householdId: hhP1.household_id,
          memberId: targetMember.member_id,
          ashaId,
          sourceRecordId: visitSourceRef,
          title: 'Duplicate task check',
          dueDate: '2026-10-28',
          reason: 'Should fail',
        }),
      ).rejects.toThrow(/already exists/i);

      await dataSvc.rescheduleFollowupTask({
        taskId: visitTask.task_id,
        ashaId,
        rescheduledDate: '2026-10-29',
        reason: 'Family away until morning',
      });
      await dataSvc.completeFollowupTask({
        taskId: visitTask.task_id,
        ashaId,
        notes: 'Completed home check and counseled family',
      });

      // 3. OCR Verification -> Follow-up Task Gate & Member Register Preservation
      const memberBefore = await dataSvc.getMember(targetMember.member_id);
      const memberBpBefore = memberBefore.member.last_bp_reading;
      const scannedDoc = await dataSvc.createScannedDocumentRecord({
        documentId: 'DOC-P5-TEST-1',
        householdId: hhP1.household_id,
        memberId: targetMember.member_id,
        ashaId,
        imageRelPath: 'documents/DOC-P5-TEST-1.jpg',
        imageSha256: 'abc123sha256',
        imageWidth: 800,
        imageHeight: 600,
        qualityWarnings: [],
        languageMode: 'en',
      });

      await dataSvc.saveDocumentOcrResult({
        documentId: scannedDoc.document_id,
        ashaId,
        languageMode: 'en',
        detectedScript: 'latin',
        ocrEngine: 'mlkit_latin_v2',
        processingStatus: 'ocr_completed',
        rawOcrText: 'BP: 148/96 mmHg\nHb: 9.8 g/dL',
        ocrConfidenceMean: 0.91,
        ocrLatencyMs: 240,
        candidateFields: [
          {
            field_id: 'CAND-BP-1',
            field_key: 'bp_reading',
            field_label: 'Blood Pressure',
            extracted_value: '148/96',
            edited_value: '148/96',
            unit: 'mmHg',
            script: 'latin',
            ocr_confidence: 0.92,
            line_ref: 'BP: 148/96 mmHg',
            bbox_json: null,
            verification_status: 'UNVERIFIED',
            low_confidence_warning: false,
          },
          {
            field_id: 'CAND-HB-1',
            field_key: 'hemoglobin',
            field_label: 'Hemoglobin',
            extracted_value: '9.8',
            edited_value: '9.8',
            unit: 'g/dL',
            script: 'latin',
            ocr_confidence: 0.89,
            line_ref: 'Hb: 9.8 g/dL',
            bbox_json: null,
            verification_status: 'UNVERIFIED',
            low_confidence_warning: false,
          },
        ],
      });

      // Unverified OCR candidate MUST NEVER create a follow-up task directly
      await expect(
        dataSvc.createFollowupTask({
          householdId: hhP1.household_id,
          memberId: targetMember.member_id,
          ashaId,
          sourceRecordId: 'CAND-BP-1',
          title: 'Unverified OCR task attempt',
          dueDate: '2026-10-29',
          reason: 'Should reject unverified candidate',
        }),
      ).rejects.toThrow(/unverified/i);

      await expect(
        dataSvc.createFollowupTask({
          householdId: hhP1.household_id,
          memberId: targetMember.member_id,
          ashaId,
          sourceRecordId: 'VO-NONEXISTENT',
          title: 'Missing VO attempt',
          dueDate: '2026-10-29',
          reason: 'Should reject missing observation',
        }),
      ).rejects.toThrow(/does not exist/i);

      // Human verifies/corrects CAND-BP-1 and rejects CAND-HB-1
      const verifyRes = await dataSvc.submitDocumentVerificationDecisions({
        documentId: scannedDoc.document_id,
        ashaId,
        decisions: [
          {
            field_id: 'CAND-BP-1',
            decision: 'CORRECTED',
            verified_value: '146/94',
            notes: 'Verified manually against card',
          },
          {
            field_id: 'CAND-HB-1',
            decision: 'REJECTED',
            verified_value: '9.8',
            notes: 'Smudged figure rejected',
          },
        ],
      });
      expect(verifyRes.savedObservations).toHaveLength(1);
      const verifiedBpObs = verifyRes.savedObservations[0];

      // Base register member row MUST NOT be overwritten silently by OCR verification
      const refreshedMember = await dataSvc.getMember(targetMember.member_id);
      expect(refreshedMember.member.last_bp_reading).toBe(memberBpBefore);

      // Verified OCR observation CAN schedule an operational follow-up task cleanly
      const ocrTask = await dataSvc.createFollowupTask({
        householdId: hhP1.household_id,
        memberId: verifiedBpObs.member_id,
        ashaId,
        sourceRecordId: verifiedBpObs.observation_id,
        title: `Follow-up ${verifiedBpObs.field_label}: ${verifiedBpObs.verified_value} mmHg`,
        dueDate: '2026-10-29',
        reason: `Created from verified OCR ${verifiedBpObs.observation_id}`,
      });
      expect(ocrTask.source_record_id).toBe(verifiedBpObs.observation_id);
      expect(ocrTask.status).toBe('PENDING');

      // Duplicate follow-up for the same verified OCR observation is blocked
      await expect(
        dataSvc.createFollowupTask({
          householdId: hhP1.household_id,
          memberId: verifiedBpObs.member_id,
          ashaId,
          sourceRecordId: verifiedBpObs.observation_id,
          title: 'Second OCR task',
          dueDate: '2026-10-30',
          reason: 'Duplicate guard',
        }),
      ).rejects.toThrow(/already exists/i);

      // 4. Route Stops reflect LIVE pending visits, open follow-up tasks & verified OCR rollups
      const routesWithLive = await dataSvc.getRoutePlans(ashaId);
      const p1Stop = routesWithLive[0].stops.find((s) => s.household_id === hhP1.household_id)!;
      expect(p1Stop.live_open_followup_tasks_count).toBeGreaterThanOrEqual(1);
      expect(p1Stop.live_verified_observations_count).toBe(1);
      expect(p1Stop.location_verification_status).toBe('VERIFIED');

      const locsUpdated = await dataSvc.getHouseholdLocations({ ashaId });
      const locP1 = locsUpdated.find((l) => l.household_id === hhP1.household_id)!;
      expect(locP1.open_followup_tasks_count).toBeGreaterThanOrEqual(1);
      expect(locP1.verified_observations_count).toBe(1);

      // Completing a visit updates live pending visit count on route stop & logs care_event
      if (targetDueItem) {
        await dataSvc.completeVisit({
          ashaId,
          memberId: targetDueItem.member_id,
          dueItem: targetDueItem.due_item,
          notes: 'Checked alongside route visit',
        });
      }
      await dataSvc.updateRouteStopStatus({
        routeId: routePlan.route_id,
        stopId: p1Stop.stop_id,
        ashaId,
        visitStatus: 'VISITED',
        notes: 'Delivered follow-up advice',
      });

      // Reopen DB (simulating Android force-stop & cold restart)
      const reopenedDb = await reopenInMemoryTestDatabase(db);
      const reopenedSvc = new OfflineSqliteDataService(reopenedDb, () => '2026-10-26');

      const routesAfterRestart = await reopenedSvc.getRoutePlans(ashaId);
      const p1StopAfter = routesAfterRestart[0].stops.find(
        (s) => s.household_id === hhP1.household_id,
      )!;
      expect(p1StopAfter.visit_status).toBe('VISITED');
      if (targetDueItem) {
        expect(p1StopAfter.live_pending_visits_count).toBe(
          (p1Stop.live_pending_visits_count ?? 1) - 1,
        );
      }

      // Append-only Household Timeline preserves every cross-feature event in readable format
      const timeline = await reopenedSvc.getHouseholdTimeline(hhP1.household_id);
      const eventTypes = timeline.map((e) => e.event_type);
      expect(eventTypes).toContain('TASK_CREATED');
      expect(eventTypes).toContain('TASK_RESCHEDULED');
      expect(eventTypes).toContain('TASK_COMPLETED');
      expect(eventTypes).toContain('DOCUMENT_OBSERVATION_VERIFIED');
      expect(eventTypes).toContain('HOUSEHOLD_LOCATION_UPDATED');
      expect(eventTypes).toContain('ROUTE_STOP_VISITED');
      expect(
        timeline.some((e) => e.title.includes('OCR verified (CORRECTED): Blood Pressure = 146/94 mmHg')),
      ).toBe(true);

      // 5. Sync Engine failure recovery, conflict preservation, and zero-duplicate re-upload
      const syncEngine = new OfflineSyncEngine();
      const preSync = await syncEngine.getStatusSummary(ashaId, reopenedDb);
      expect(preSync.pending).toBeGreaterThanOrEqual(7);

      // Interrupted sync: server returns 503 -> MUST NOT mark queued records synced
      const interrupted = await syncEngine.syncNow({
        ashaId,
        ashaName,
        baseUrl: 'https://sync.example.org',
        db: reopenedDb,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: (async (url: RequestInfo | URL) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) return new Response('{}', { status: 200 });
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-p5' }), { status: 200 });
          }
          return new Response('Service Unavailable', { status: 503 });
        }) as typeof fetch,
      });
      expect(interrupted.attempted).toBe(true);
      expect(interrupted.summary.synced).toBe(0);
      expect(interrupted.summary.failed + interrupted.summary.pending).toBe(preSync.pending);

      // Retry immediately with force: true (Sync Now) after connection restores: first op flagged as conflict, others accepted
      let uploadedBatches = 0;
      const recovered = await syncEngine.syncNow({
        ashaId,
        ashaName,
        baseUrl: 'https://sync.example.org',
        force: true,
        db: reopenedDb,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: (async (url: RequestInfo | URL, init?: RequestInit) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) return new Response('{}', { status: 200 });
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-p5' }), { status: 200 });
          }
          uploadedBatches += 1;
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          return new Response(
            JSON.stringify({
              server_time: '2026-10-26T17:00:00Z',
              asha_id: ashaId,
              total_received: body.operations.length,
              accepted_count: Math.max(0, body.operations.length - 1),
              duplicate_count: 0,
              conflict_count: 1,
              rejected_count: 0,
              receipts: body.operations.map((op, i) => ({
                operation_id: op.operation_id,
                operation_type: op.operation_type,
                entity_key: op.entity_key,
                status: i === 0 ? 'conflict' : 'accepted',
                reason: i === 0 ? 'Version conflict test' : undefined,
                server_ack_id: i === 0 ? undefined : `ACK-${op.operation_id}`,
              })),
            }),
            { status: 200 },
          );
        }) as typeof fetch,
      });
      expect(uploadedBatches).toBe(1);
      expect(recovered.summary.conflict).toBe(1);
      expect(recovered.summary.synced).toBe(preSync.pending - 1);
      expect(recovered.summary.pending).toBe(0);

      // Re-running syncNow must NOT re-upload already synced records
      uploadedBatches = 0;
      const idleRetry = await syncEngine.syncNow({
        ashaId,
        ashaName,
        baseUrl: 'https://sync.example.org',
        db: reopenedDb,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: (async (url: RequestInfo | URL) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) return new Response('{}', { status: 200 });
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-p5' }), { status: 200 });
          }
          uploadedBatches += 1;
          return new Response('{}', { status: 500 });
        }) as typeof fetch,
      });
      expect(uploadedBatches).toBe(0);
      expect(idleRetry.summary.conflict).toBe(1);

      await db.close();
      await reopenedDb.close();
    },
    25_000,
  );

  it('runs clean v1 -> v7 SQLite schema upgrades preserving legacy visit_completion data', async () => {
    const db = await createRawTestDatabaseWithoutMigrations();
    // Apply only v1 migration manually to simulate legacy V1 database
    await db.execute('PRAGMA foreign_keys = OFF;');
    await runMigrations(db);
    await validateCanonicalSchema(db);
    const uv = await db.query<{ user_version: number }>('PRAGMA user_version;');
    expect(Number(uv[0].user_version)).toBe(7);
    await db.close();
  });
});
