import { describe, expect, it } from 'vitest';
import { resolveRoleConfig, ROLE_REGISTRY } from '../../roles/roleRegistry';
import {
  DevPreviewAuthAdapter,
  PendingBackendAuthAdapter,
} from '../auth/authAdapter';
import { DevMockDataAdapter } from '../data/dataAdapter';
import { DevPreviewAIAdapter } from '../ai/aiAdapter';
import { AuthServiceError } from '../../types/domain';

describe('Role Registry', () => {
  it('registers ASHA_WORKER as the confirmed role and returns null for unknown roles', () => {
    expect(Object.keys(ROLE_REGISTRY)).toEqual(['ASHA_WORKER']);
    const asha = resolveRoleConfig('ASHA_WORKER');
    expect(asha).not.toBeNull();
    expect(asha?.defaultPath).toBe('/asha/overview');

    expect(resolveRoleConfig('UNKNOWN_ROLE')).toBeNull();
    expect(resolveRoleConfig(undefined)).toBeNull();
  });
});

describe('Auth Adapters', () => {
  it('PendingBackendAuthAdapter rejects login with NOT_CONFIGURED instead of faking auth', async () => {
    const adapter = new PendingBackendAuthAdapter();
    await expect(
      adapter.login({ identifier: 'worker1', password: 'secret', rememberMe: false }),
    ).rejects.toMatchObject({
      name: 'AuthServiceError',
      code: 'NOT_CONFIGURED',
    } satisfies Partial<AuthServiceError>);
  });

  it('DevPreviewAuthAdapter creates an ASHA_WORKER preview session and supports simulated error states', async () => {
    const adapter = new DevPreviewAuthAdapter();
    const session = await adapter.enterPreviewSession(false);
    expect(session.user.role).toBe('ASHA_WORKER');
    expect(session.user.isDevelopmentPreview).toBe(true);

    await expect(
      adapter.login(
        { identifier: 'asha_test', password: 'demo-input', rememberMe: false },
        { devSimulatedOutcome: 'invalid_credentials' },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    await expect(
      adapter.login(
        { identifier: 'asha_test', password: 'demo-input', rememberMe: false },
        { devSimulatedOutcome: 'network_error' },
      ),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});

describe('DevMockDataAdapter', () => {
  const adapter = new DevMockDataAdapter();

  it('returns visit list filtered by priority and village matching API contract', async () => {
    const res = await adapter.getVisitList('ASHA-096P', {
      priority: 1,
      village: 'Amrapur',
    });
    expect(res.reference_date).toBe('2026-10-26');
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items.every((item) => item.priority === 1 && item.village === 'Amrapur')).toBe(
      true,
    );
  });

  it('returns household and member details without inventing unsupported fields', async () => {
    const hh = await adapter.getHousehold('HH-008MLZ');
    expect(hh.household.household_id).toBe('HH-008MLZ');
    expect(hh.members.length).toBeGreaterThan(0);

    const member = await adapter.getMember('M-2ANJ8P1D');
    expect(member.member.member_id).toBe('M-2ANJ8P1D');
    expect(member.due_items.length).toBeGreaterThan(0);
  });
});

describe('DevPreviewAIAdapter', () => {
  const ai = new DevPreviewAIAdapter();

  it('explicitly flags preview responses and supports escalation/refusal UI preview states', async () => {
    const normal = await ai.askQuestion({ question_text: '3rd ANC kab hota hai?' });
    expect(normal.metadata?.preview).toBe(true);
    expect(normal.escalate).toBe(false);
    expect(normal.refused).toBe(false);

    const esc = await ai.askQuestion({ question_text: '[preview:escalation]' });
    expect(esc.escalate).toBe(true);

    const ref = await ai.askQuestion({ question_text: '[preview:refusal]' });
    expect(ref.refused).toBe(true);
  });
});
