import React from 'react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { validateTrustedBackendUrl } from '../../services/api/apiConfig';
import {
  computeWordErrorRate,
  normalizePluginError,
  offlineVoiceService,
  voiceLocaleLabel,
} from '../../services/voice/offlineVoiceService';
import {
  formatElapsedTime,
  readStoredVoiceLocale,
  VoiceLanguageSelector,
  VoiceReviewPanel,
} from '../../components/common/VoiceNoteControl';
import { buildCompactReferralSms, buildSmsLaunchUri, MAX_REFERRAL_SMS_CHARS } from '../../utils/referralSms';
import { OfflineDataPackage } from '../dataPackageImporter';
import { initializeOfflineDatabaseWithPackage } from '../offlineBootstrap';
import { OfflineSqliteDataService } from '../offlineDataService';
import { createInMemoryTestDatabase } from '../sqliteDriver';
import {
  computeExponentialBackoffMs,
  OfflineSyncEngine,
  recoverStuckSyncOperations,
} from '../syncEngine';

const PACKAGE_PATH = resolve(__dirname, '../../../public/offline/data_package.v1.json');
const HAS_PACKAGE = existsSync(PACKAGE_PATH);

describe('Stretch Goals: Offline Telugu Follow-up Notes, Sync Queue & Voice Safety', () => {
  it.skipIf(!HAS_PACKAGE)(
    'queues visit completions, alert updates, and Telugu follow-up notes transactionally, handles crashes/failures/conflicts, and syncs idempotently',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');

      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const syncEngine = new OfflineSyncEngine();

      const visits = await dataSvc.getVisitList('ASHA-096P');
      const v0 = visits.items[0];
      const alerts = await dataSvc.getEscalationAlerts('ASHA-096P');
      const a0 = alerts.items[0];

      // 1. Transactional offline saves + queue creation (never stores credentials in payload)
      await dataSvc.completeVisit({
        memberId: v0.member_id,
        dueItem: v0.due_item,
        ashaId: 'ASHA-096P',
        notes: 'గర్భిణి పరీక్ష పూర్తయింది',
      });
      await dataSvc.updateAlertStatus({
        alert: a0,
        ashaId: 'ASHA-096P',
        nextStatus: 'acknowledged',
      });
      const note = await dataSvc.addFollowupNote({
        ashaId: 'ASHA-096P',
        householdId: v0.household_id,
        memberId: v0.member_id,
        noteText: 'మందులు సమయానికి తీసుకుంటున్నారు',
      });
      expect(note.note_language).toBe('te');

      const notesList = await dataSvc.getFollowupNotes({ householdId: v0.household_id });
      expect(notesList).toHaveLength(1);
      expect(notesList[0].note_text).toBe('మందులు సమయానికి తీసుకుంటున్నారు');

      const qRows = await db.query<{ operation_id: string; payload_json: string; status: string }>(
        `SELECT operation_id, payload_json, status FROM sync_queue ORDER BY created_at ASC;`,
      );
      expect(qRows).toHaveLength(3);
      expect(qRows.every((r) => r.status === 'pending')).toBe(true);
      expect(qRows.every((r) => !/password|token|secret/i.test(r.payload_json))).toBe(true);

      // 2. When offline, operations must remain pending
      const offlineOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://192.168.1.50:8001',
        networkChecker: async () => ({ connected: false, connectionType: 'none' }),
      });
      expect(offlineOutcome.attempted).toBe(false);
      expect(offlineOutcome.summary.pending).toBe(3);

      // 3. Wi-Fi connected but backend unreachable -> STILL stays pending (never falsely marks synced)
      const unreachableOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://192.168.1.50:8001',
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async () => {
          throw new Error('ECONNREFUSED');
        },
      });
      expect(unreachableOutcome.attempted).toBe(false);
      expect(unreachableOutcome.summary.pending).toBe(3);
      expect(unreachableOutcome.summary.backendReachable).toBe(false);

      // 4. Crash recovery: stranded `syncing` row returns to `pending`
      await db.run(`UPDATE sync_queue SET status = 'syncing' WHERE operation_id = ?;`, [
        qRows[0].operation_id,
      ]);
      const recoveredCount = await recoverStuckSyncOperations(db);
      expect(recoveredCount).toBe(1);

      // 5. Server failure triggers `failed` + exponential backoff
      expect(computeExponentialBackoffMs(0)).toBe(2000);
      expect(computeExponentialBackoffMs(1)).toBe(4000);
      expect(computeExponentialBackoffMs(2)).toBe(8000);

      const failOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://192.168.1.50:8001',
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (input) => {
          const url = String(input);
          if (url.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (url.endsWith('/v1/data/sync/token')) {
            return new Response(
              JSON.stringify({ access_token: 'tok.1', token_type: 'bearer', asha_id: 'ASHA-096P' }),
              { status: 200 },
            );
          }
          return new Response(JSON.stringify({ detail: 'Temporary 503' }), { status: 503 });
        },
      });
      expect(failOutcome.attempted).toBe(true);
      expect(failOutcome.summary.failed).toBe(3);

      // 6. Forced manual sync succeeds with explicit receipts (2 accepted, 1 conflict)
      const okOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://192.168.1.50:8001',
        force: true,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (input, init) => {
          const url = String(input);
          if (url.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (url.endsWith('/v1/data/sync/token')) {
            return new Response(
              JSON.stringify({ access_token: 'tok.2', token_type: 'bearer', asha_id: 'ASHA-096P' }),
              { status: 200 },
            );
          }
          const body = JSON.parse(String(init?.body || '{}')) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          return new Response(
            JSON.stringify({
              server_time: '2026-12-16T12:00:00Z',
              asha_id: 'ASHA-096P',
              total_received: body.operations.length,
              accepted_count: 2,
              duplicate_count: 0,
              conflict_count: 1,
              rejected_count: 0,
              receipts: body.operations.map((op, idx) =>
                idx === 1
                  ? {
                      operation_id: op.operation_id,
                      operation_type: op.operation_type,
                      entity_key: op.entity_key,
                      status: 'conflict',
                      detail: 'Newer server status exists',
                    }
                  : {
                      operation_id: op.operation_id,
                      operation_type: op.operation_type,
                      entity_key: op.entity_key,
                      status: 'accepted',
                      server_ack_id: `ACK-${idx}`,
                    },
              ),
            }),
            { status: 200 },
          );
        },
      });
      expect(okOutcome.attempted).toBe(true);
      expect(okOutcome.summary.synced).toBe(2);
      expect(okOutcome.summary.conflict).toBe(1);
      expect(okOutcome.summary.failed).toBe(0);

      // 7. Re-running sync must NOT re-submit already-synced or conflict items
      let dispatchCalls = 0;
      const noopOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://192.168.1.50:8001',
        force: true,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (input) => {
          if (String(input).endsWith('/v1/data/sync')) dispatchCalls += 1;
          return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
        },
      });
      expect(noopOutcome.attempted).toBe(false);
      expect(dispatchCalls).toBe(0);

      // 8. Local records survive after sync completes
      const savedNotesAfterSync = await dataSvc.getFollowupNotes({ householdId: v0.household_id });
      expect(savedNotesAfterSync).toHaveLength(1);
      const savedAlertsAfterSync = await dataSvc.getEscalationAlerts('ASHA-096P');
      expect(savedAlertsAfterSync.items.find((a) => a.id === a0.id)?.status).toBe('acknowledged');

      await db.close();
    },
    15_000,
  );

  it.skipIf(!HAS_PACKAGE)(
    'rejects untrusted non-HTTPS endpoints and recovers safely from mid-sync connection interruption',
    async () => {
      expect(validateTrustedBackendUrl('http://evil.example.com:8001').valid).toBe(false);
      expect(validateTrustedBackendUrl('http://user:pass@127.0.0.1:8001').valid).toBe(false);
      expect(validateTrustedBackendUrl('ftp://192.168.1.5:8001').valid).toBe(false);
      expect(validateTrustedBackendUrl('https://swasthya.example.org').valid).toBe(true);
      expect(validateTrustedBackendUrl('http://192.168.1.5:8001').valid).toBe(true);
      expect(validateTrustedBackendUrl('http://vidwan-pc.local:8001').valid).toBe(true);

      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
      const syncEngine = new OfflineSyncEngine();

      const visits = await dataSvc.getVisitList('ASHA-096P');
      const hhId = visits.items[0].household_id;
      await dataSvc.addFollowupNote({
        ashaId: 'ASHA-096P',
        householdId: hhId,
        noteText: 'అంతర్జాలం పోయినప్పుడు సేవ్ చేసిన నోట్',
      });

      // Untrusted HTTP public endpoint must never be contacted
      let contacted = 0;
      const untrustedOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'http://untrusted-public.example.net:8001',
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async () => {
          contacted += 1;
          return new Response('{}', { status: 200 });
        },
      });
      expect(untrustedOutcome.attempted).toBe(false);
      expect(contacted).toBe(0);
      expect(untrustedOutcome.summary.pending).toBe(1);

      // Simulate connection interruption right during /v1/data/sync POST
      const dropOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'https://trusted-sync.example.org',
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (input) => {
          const url = String(input);
          if (url.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (url.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok.drop' }), { status: 200 });
          }
          throw new Error('Network connection lost mid-POST');
        },
      });
      expect(dropOutcome.attempted).toBe(true);
      expect(dropOutcome.summary.failed).toBe(1);
      expect(dropOutcome.summary.synced).toBe(0);

      // Simulated retry where server already accepted the first attempt -> returns `duplicate`
      const retryOutcome = await syncEngine.syncNow({
        db,
        ashaId: 'ASHA-096P',
        ashaName: 'Sunaina Devi',
        baseUrl: 'https://trusted-sync.example.org',
        force: true,
        networkChecker: async () => ({ connected: true, connectionType: 'wifi' }),
        fetchImpl: async (input, init) => {
          const url = String(input);
          if (url.endsWith('/v1/data/health')) {
            return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
          }
          if (url.endsWith('/v1/data/sync/token')) {
            return new Response(JSON.stringify({ access_token: 'tok.retry' }), { status: 200 });
          }
          const body = JSON.parse(String(init?.body || '{}')) as {
            operations: Array<{ operation_id: string; operation_type: string; entity_key: string }>;
          };
          const op = body.operations[0];
          return new Response(
            JSON.stringify({
              server_time: '2026-12-16T12:05:00Z',
              asha_id: 'ASHA-096P',
              total_received: 1,
              accepted_count: 0,
              duplicate_count: 1,
              conflict_count: 0,
              rejected_count: 0,
              receipts: [
                {
                  operation_id: op.operation_id,
                  operation_type: op.operation_type,
                  entity_key: op.entity_key,
                  status: 'duplicate',
                  server_ack_id: 'ACK-ORIG-01',
                },
              ],
            }),
            { status: 200 },
          );
        },
      });
      expect(retryOutcome.summary.failed).toBe(0);
      expect(retryOutcome.summary.synced).toBe(1);

      await db.close();
    },
    15_000,
  );

  it('normalizes voice plugin errors, handles non-native environments gracefully, and computes WER', async () => {
    const caps = await offlineVoiceService.getCapabilities();
    expect(caps.supported).toBe(false);
    expect(caps.locale).toBe('auto');
    expect(caps.modelState).toBe('missing');

    await expect(offlineVoiceService.startListening()).rejects.toMatchObject({
      code: 'device_unsupported',
    });

    expect(normalizePluginError({ code: 'permission_denied', message: 'Denied' }).code).toBe(
      'permission_denied',
    );
    expect(normalizePluginError(new Error('Vosk model missing')).code).toBe('model_missing');

    expect(formatElapsedTime(0)).toBe('0:00');
    expect(formatElapsedTime(65)).toBe('1:05');

    const exact = computeWordErrorRate('గర్భిణి మహిళకు రక్త పరీక్ష', 'గర్భిణి మహిళకు రక్త పరీక్ష');
    expect(exact.wer).toBe(0);
    expect(exact.referenceWords).toBe(4);

    const partial = computeWordErrorRate(
      'గర్భిణి మహిళకు రక్త పరీక్ష చేయాలి',
      'గర్భిణి పరీక్ష చేయాలి',
    );
    expect(partial.deletions).toBe(2);
    expect(partial.wer).toBeCloseTo(0.4, 4);
  });

  it.skipIf(!HAS_PACKAGE)(
    'surfaces follow-up note validation/write errors cleanly without losing existing notes',
    async () => {
      const pkg = JSON.parse(readFileSync(PACKAGE_PATH, 'utf-8')) as OfflineDataPackage;
      const db = await createInMemoryTestDatabase();
      await initializeOfflineDatabaseWithPackage(db, pkg, '2026-10-26');
      const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');

      const visits = await dataSvc.getVisitList('ASHA-096P');
      const hhId = visits.items[0].household_id;

      await dataSvc.addFollowupNote({
        ashaId: 'ASHA-096P',
        householdId: hhId,
        memberId: null,
        noteText: 'First preserved note',
      });

      await expect(
        dataSvc.addFollowupNote({
          ashaId: 'ASHA-096P',
          householdId: hhId,
          memberId: null,
          noteText: '   ',
        }),
      ).rejects.toThrow(/must not be empty/i);

      await expect(
        dataSvc.addFollowupNote({
          ashaId: 'WRONG-ASHA',
          householdId: hhId,
          memberId: null,
          noteText: 'Unauthorized write',
        }),
      ).rejects.toThrow(/not assigned/i);

      const remaining = await dataSvc.getFollowupNotes({ householdId: hhId });
      expect(remaining).toHaveLength(1);
      expect(remaining[0].note_text).toBe('First preserved note');

      const qAfterFailure = await db.query<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM sync_queue;`,
      );
      expect(Number(qAfterFailure[0].cnt)).toBe(1);

      await db.close();
    },
    15_000,
  );

  it('auto-builds compact <=160 char referral SMS, queues offline idempotently, and handles voice output validation', async () => {
    const longSms = buildCompactReferralSms({
      sectionIds: ['ESC-2.2', 'ESC-2.3'],
      ashaId: 'ASHA-096P',
      village: 'Amrapur',
      memberId: 'M-123456',
      summaryHint:
        'REFER IMMEDIATELY to Chandrapuri District Hospital for bleeding in third trimester and high BP danger signs without delay.',
    });
    expect(longSms.length).toBeLessThanOrEqual(MAX_REFERRAL_SMS_CHARS);
    expect(longSms).toContain('URGENT REFERRAL -> Chandrapuri DH / 108');
    expect(longSms).toContain('Sec:ESC-2.2,ESC-2.3');
    expect(longSms).toContain('ASHA:ASHA-096P');
    expect(buildSmsLaunchUri(longSms)).toContain('sms:?body=');

    const db = await createInMemoryTestDatabase();
    const dataSvc = new OfflineSqliteDataService(db, () => '2026-10-26');
    const queued = await dataSvc.queueReferralSms({
      sourceType: 'ai_escalation',
      sourceRefId: 'assistant-msg-1',
      ashaId: 'ASHA-096P',
      memberId: 'M-123456',
      sectionIds: ['ESC-2.2'],
      smsBody: longSms,
    });
    expect(queued.status).toBe('queued');

    // Idempotent duplicate sourceRefId returns existing queued entry
    const dedup = await dataSvc.queueReferralSms({
      sourceType: 'ai_escalation',
      sourceRefId: 'assistant-msg-1',
      ashaId: 'ASHA-096P',
      sectionIds: ['ESC-2.2'],
      smsBody: longSms,
    });
    expect(dedup.sms_id).toBe(queued.sms_id);

    await dataSvc.markReferralSmsDispatched(queued.sms_id);
    const outbox = await dataSvc.listReferralSmsOutbox('ASHA-096P');
    expect(outbox).toHaveLength(1);
    expect(outbox[0].status).toBe('dispatched_sms');

    await expect(offlineVoiceService.speak('   ')).rejects.toThrow(/nothing to read aloud/i);
    await db.close();
  });

  it('renders VoiceLanguageSelector pills cleanly and labels English/Hindi/Telugu/Auto voice states accurately', () => {
    expect(voiceLocaleLabel('en-GB')).toBe('English');
    expect(voiceLocaleLabel('hi-IN')).toBe('Hindi');
    expect(voiceLocaleLabel('te-IN')).toBe('Telugu');
    expect(voiceLocaleLabel('auto')).toBe('Auto (Offline)');
    expect(readStoredVoiceLocale('auto')).toBe('auto');

    const hiMarkup = renderToStaticMarkup(
      React.createElement(VoiceLanguageSelector, {
        selectedLocale: 'hi-IN',
        onChange: () => undefined,
      }),
    );
    expect(hiMarkup).toContain('EN');
    expect(hiMarkup).toContain('हिन्दी');
    expect(hiMarkup).toContain('తెలుగు');
    expect(hiMarkup).toContain('Auto');
    expect(hiMarkup).toContain('aria-pressed="true" aria-label="Voice language: Hindi"');

    const teListening = renderToStaticMarkup(
      React.createElement(VoiceReviewPanel, {
        status: 'listening',
        locale: 'te-IN',
        livePartial: 'జ్వరం ఉంది',
        elapsedSeconds: 12,
        draftTranscript: '',
        errorMsg: null,
        onChangeDraft: () => undefined,
        onConfirmInsert: () => undefined,
        onRetry: () => undefined,
        onDiscard: () => undefined,
      }),
    );
    expect(teListening).toContain('Listening (Telugu)');
    expect(teListening).toContain('0:12');
    expect(teListening).toContain('జ్వరం ఉంది');

    const aiAssistantMarkup = renderToStaticMarkup(
      React.createElement(VoiceLanguageSelector, {
        selectedLocale: 'auto',
        onChange: () => undefined,
        excludeLocales: ['te-IN'],
      }),
    );
    expect(aiAssistantMarkup).toContain('EN');
    expect(aiAssistantMarkup).toContain('हिन्दी');
    expect(aiAssistantMarkup).toContain('Auto');
    expect(aiAssistantMarkup).not.toContain('తెలుగు');
  });
});
