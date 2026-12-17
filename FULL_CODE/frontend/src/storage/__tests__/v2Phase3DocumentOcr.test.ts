import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectDominantScript,
  extractCandidateFieldsFromOcr,
  normalizeMultilingualDigits,
} from '../../utils/ocrFieldExtractor';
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

describe('MedShield V2 Phase 3: Offline Multilingual Document Scanning, OCR Extraction & Human Verification', () => {
  it('extracts English, Hindi Devanagari (with native digits), and Telugu (with native vowel signs/digits) starting UNVERIFIED', () => {
    // 1. English synthetic lab/ANC card
    const enText = [
      'Patient Name: Lakshmi Devi',
      'Date: 26/10/2026',
      'BP: 148/94 mmHg',
      'Hb: 8.6 g/dL',
      'MUAC: 11.4 cm',
    ].join('\n');
    const enFields = extractCandidateFieldsFromOcr(enText, [
      { lineRef: 'L1', text: 'Patient Name: Lakshmi Devi', engine: 'mlkit_latin', script: 'latin', confidence: 0.91 },
      { lineRef: 'L2', text: 'Date: 26/10/2026', engine: 'mlkit_latin', script: 'latin', confidence: 0.89 },
      { lineRef: 'L3', text: 'BP: 148/94 mmHg', engine: 'mlkit_latin', script: 'latin', confidence: 0.65 },
      { lineRef: 'L4', text: 'Hb: 8.6 g/dL', engine: 'mlkit_latin', script: 'latin', confidence: 0.92 },
      { lineRef: 'L5', text: 'MUAC: 11.4 cm', engine: 'mlkit_latin', script: 'latin', confidence: 0.84 },
    ]);

    expect(enFields.length).toBeGreaterThanOrEqual(5);
    expect(enFields.every((f) => f.verification_status === 'UNVERIFIED')).toBe(true);
    const enBp = enFields.find((f) => f.field_key === 'blood_pressure');
    expect(enBp?.extracted_value).toBe('148/94');
    expect(enBp?.low_confidence_warning).toBe(true);
    expect(enFields.find((f) => f.field_key === 'document_date')?.extracted_value).toBe('2026-10-26');
    expect(enFields.find((f) => f.field_key === 'haemoglobin_gdl')?.extracted_value).toBe('8.6');
    expect(enFields.find((f) => f.field_key === 'muac_cm')?.extracted_value).toBe('11.4');

    // 2. Hindi Devanagari with conjuncts and Devanagari numerals
    const hiText = [
      'रोगी का नाम: सुनीता देवी',
      'रक्तचाप: १३०/८० mmHg',
      'हीमोग्लोबिन: ९.५ g/dL',
      'शुगर: १६५ mg/dL',
      'वजन: ५४.५ kg',
    ].join('\n');
    expect(detectDominantScript(hiText)).toBe('mixed'); // includes unit ASCII + Devanagari
    expect(normalizeMultilingualDigits('१३०/८०')).toBe('130/80');
    const hiFields = extractCandidateFieldsFromOcr(hiText);
    expect(hiFields.every((f) => f.verification_status === 'UNVERIFIED')).toBe(true);
    expect(hiFields.find((f) => f.field_key === 'blood_pressure')?.extracted_value).toBe('130/80');
    expect(hiFields.find((f) => f.field_key === 'haemoglobin_gdl')?.extracted_value).toBe('9.5');
    expect(hiFields.find((f) => f.field_key === 'blood_sugar_mgdl')?.extracted_value).toBe('165');
    expect(hiFields.find((f) => f.field_key === 'weight_kg')?.extracted_value).toBe('54.5');
    // Name preserved verbatim in original Devanagari script (no silent translation!)
    expect(hiFields.find((f) => f.field_key === 'patient_name_text')?.extracted_value).toBe('सुनीता देवी');

    // 3. Telugu script with conjuncts, virama, vowel signs & Telugu numerals
    const teText = [
      'రోగి పేరు: పద్మ కుమారి',
      'బీపీ: ౧౪౦/౯౦ mmHg',
      'హెచ్‌బి: ౧౦.౨ g/dL',
      'షుగర్: ౧౮౦ mg/dL',
      'బరువు: ౫౨ kg',
    ].join('\n');
    expect(normalizeMultilingualDigits('౧౪౦/౯౦')).toBe('140/90');
    const teFields = extractCandidateFieldsFromOcr(teText);
    expect(teFields.every((f) => f.verification_status === 'UNVERIFIED')).toBe(true);
    expect(teFields.find((f) => f.field_key === 'blood_pressure')?.extracted_value).toBe('140/90');
    expect(teFields.find((f) => f.field_key === 'haemoglobin_gdl')?.extracted_value).toBe('10.2');
    expect(teFields.find((f) => f.field_key === 'blood_sugar_mgdl')?.extracted_value).toBe('180');
    expect(teFields.find((f) => f.field_key === 'weight_kg')?.extracted_value).toBe('52');
    expect(teFields.find((f) => f.field_key === 'patient_name_text')?.extracted_value).toBe('పద్మ కుమారి');

    // 4. Empty / blank / corrupted OCR text
    expect(extractCandidateFieldsFromOcr('')).toEqual([]);
    expect(detectDominantScript('   ')).toBe('unknown');

    // 5. Real Moto G64 5G Tesseract Telugu output containing ZWNJ & space in హెచ్‌ బి + షుగర్‌
    const hwTeRaw = 'రోగి పేరు: పద్మ కుమారి\nతేదీ: 26/10/2026\nబీపీ: 140/90 ౧౧౫౫౮\nహెచ్‌ బి: 10.2 8/61\nషుగర్‌: 180 ౧౧/61\nబరువు: 52 [౮';
    const hwTeFields = extractCandidateFieldsFromOcr(hwTeRaw);
    expect(hwTeFields.find((f) => f.field_key === 'haemoglobin_gdl')?.extracted_value).toBe('10.2');
    expect(hwTeFields.find((f) => f.field_key === 'blood_sugar_mgdl')?.extracted_value).toBe('180');
    expect(hwTeFields.find((f) => f.field_key === 'blood_pressure')?.extracted_value).toBe('140/90');
    expect(hwTeFields.find((f) => f.field_key === 'weight_kg')?.extracted_value).toBe('52');
  });

  it.skipIf(!HAS_PACKAGE)(
    'enforces human verification gate, preserves base register records, survives persistence & safe-delete, and queues sync',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const hh = pkg.households[0];
      const member = pkg.members.find((m) => m.household_id === hh.household_id)!;
      const ashaId = hh.asha_id;
      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');

      // Snapshot base member profile before scanning
      const memberBefore = await dataSvc.getMember(member.member_id);

      // 1. Capture document (with synthetic blur + low-light warnings)
      const doc = await dataSvc.createScannedDocumentRecord({
        documentId: 'DOC-SYN-1',
        householdId: hh.household_id,
        memberId: member.member_id,
        ashaId,
        imageRelPath: `scanned_docs/${hh.household_id}/DOC-SYN-1.jpg`,
        imageSha256: 'abc123sha256',
        imageWidth: 1200,
        imageHeight: 900,
        qualityWarnings: ['Image appears blurry (sharpness=9.4); text may need manual correction.'],
        languageMode: 'te',
      });
      expect(doc.processing_status).toBe('captured');

      // 2. Save OCR extraction result — even if a caller passes non-UNVERIFIED, service resets to UNVERIFIED
      const candidates = extractCandidateFieldsFromOcr('బీపీ: 150/96 mmHg\nహెచ్‌బి: 8.2 g/dL');
      const afterOcr = await dataSvc.saveDocumentOcrResult({
        documentId: doc.document_id,
        ashaId,
        languageMode: 'te',
        detectedScript: 'telugu',
        ocrEngine: 'tesseract4android_tel',
        processingStatus: 'ocr_completed',
        rawOcrText: 'బీపీ: 150/96 mmHg\nహెచ్‌బి: 8.2 g/dL',
        ocrConfidenceMean: 0.68,
        ocrLatencyMs: 640,
        candidateFields: candidates.map((c) => ({ ...c, verification_status: 'CONFIRMED' })),
      });
      const persistedCandidates = JSON.parse(afterOcr.candidate_fields_json);
      expect(persistedCandidates.every((c: { verification_status: string }) => c.verification_status === 'UNVERIFIED')).toBe(true);

      // No verified observations or sync entries exist prior to human confirmation
      expect(await dataSvc.getVerifiedObservations({ householdId: hh.household_id })).toEqual([]);
      const syncEngine = new OfflineSyncEngine();
      const summaryBefore = await syncEngine.getStatusSummary(ashaId, db);
      expect(summaryBefore.pending).toBe(0);

      // Unauthorized ASHA cannot verify someone else's household document
      const otherAsha = pkg.ashas.find((a) => a.asha_id !== ashaId)!;
      await expect(
        dataSvc.submitDocumentVerificationDecisions({
          documentId: doc.document_id,
          ashaId: otherAsha.asha_id,
          decisions: [
            {
              field_id: persistedCandidates[0].field_id,
              decision: 'CONFIRMED',
              verified_value: '150/96',
            },
          ],
        }),
      ).rejects.toThrow(/not assigned/i);

      // 3. Explicit human verification: Confirm first field, Correct second (incorrect extraction!)
      const verifyRes = await dataSvc.submitDocumentVerificationDecisions({
        documentId: doc.document_id,
        ashaId,
        decisions: [
          {
            field_id: persistedCandidates[0].field_id,
            decision: 'CONFIRMED',
            verified_value: '150/96',
          },
          {
            field_id: persistedCandidates[1].field_id,
            decision: 'CORRECTED',
            verified_value: '9.2',
            notes: 'OCR read 8.2 on creased paper; card says 9.2',
          },
        ],
      });
      expect(verifyRes.document.processing_status).toBe('verified');
      expect(verifyRes.savedObservations).toHaveLength(2);
      expect(verifyRes.savedObservations[1].extracted_raw_value).toBe('8.2');
      expect(verifyRes.savedObservations[1].verified_value).toBe('9.2');
      expect(verifyRes.savedObservations[1].verification_status).toBe('CORRECTED');

      // Base register record MUST remain untouched!
      const memberAfter = await dataSvc.getMember(member.member_id);
      expect(memberAfter.member.last_anc_bp).toBe(memberBefore.member.last_anc_bp);
      expect(memberAfter.member.last_hb_gdl).toBe(memberBefore.member.last_hb_gdl);

      // 4. Safe delete keeps verified observations + full audit trail intact while hiding document from active list
      await dataSvc.deleteScannedDocumentRecord({ documentId: doc.document_id, ashaId });
      expect(await dataSvc.getScannedDocuments({ householdId: hh.household_id })).toEqual([]);
      expect(
        await dataSvc.getScannedDocuments({ householdId: hh.household_id, includeDeleted: true }),
      ).toHaveLength(1);
      expect(await dataSvc.getVerifiedObservations({ householdId: hh.household_id })).toHaveLength(2);

      const auditLog = await dataSvc.getDocumentAuditLog({ documentId: doc.document_id });
      const actions = auditLog.map((a) => a.action);
      expect(actions).toContain('CAPTURED');
      expect(actions).toContain('OCR_RUN');
      expect(actions).toContain('CONFIRMED');
      expect(actions).toContain('CORRECTED');
      expect(actions).toContain('DELETED');

      // 5. Simulate DB restart / export-reimport & verify pending sync_queue survives
      const reopenedDb = await reopenInMemoryTestDatabase(db);
      const summaryAfterReopen = await syncEngine.getStatusSummary(ashaId, reopenedDb);
      expect(summaryAfterReopen.pending).toBe(2);

      const queuedOps = await syncEngine.listOperations(ashaId, reopenedDb, 10);
      expect(queuedOps.every((q) => q.operation_type === 'document_verification_audit')).toBe(true);

      // 6. Sync with mock backend server verifying acknowledgement sets verified_observation.sync_status = 'synced'
      const syncOut = await syncEngine.syncNow({
        ashaId,
        ashaName: pkg.ashas.find((a) => a.asha_id === ashaId)!.asha_name,
        baseUrl: 'https://sync.example.org',
        db: reopenedDb,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: (async (url: RequestInfo | URL, init?: RequestInit) => {
          const u = String(url);
          if (u.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (u.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok-test' }), { status: 200 });
          }
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          return new Response(
            JSON.stringify({
              server_time: '2026-10-26T15:00:00Z',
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
      expect(syncOut.summary.synced).toBe(2);
      expect(syncOut.summary.pending).toBe(0);

      const reopenedSvc = new OfflineSqliteDataService(reopenedDb, () => '2026-10-26');
      const syncedObs = await reopenedSvc.getVerifiedObservations({ householdId: hh.household_id });
      expect(syncedObs.every((o) => o.sync_status === 'synced')).toBe(true);

      await db.close();
      await reopenedDb.close();
    },
    20_000,
  );
});
