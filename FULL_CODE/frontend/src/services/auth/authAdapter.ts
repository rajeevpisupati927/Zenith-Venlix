import {
  AshaLoginOut,
  AuthServiceError,
  AuthSession,
  LoginCredentials,
} from '../../types/domain';
import { ApiClientError, requestJson } from '../api/apiClient';
import { API_CONFIG } from '../api/apiConfig';

export type DevAuthPreviewOutcome = 'success' | 'invalid_credentials' | 'network_error';

export interface AuthAdapter {
  readonly mode: 'offline_sqlite' | 'backend_pending' | 'backend_api' | 'dev_preview';
  login(
    credentials: LoginCredentials,
    options?: { devSimulatedOutcome?: DevAuthPreviewOutcome },
  ): Promise<AuthSession>;
  enterPreviewSession(rememberMe?: boolean): Promise<AuthSession>;
  logout(): Promise<void>;
  restoreSession(): AuthSession | null;
  restoreSessionAsync?(): Promise<AuthSession | null>;
  requestPasswordReset(identifier: string): Promise<{ accepted: boolean; message: string }>;
  provisionAccount?(params: {
    ashaId: string;
    ashaName: string;
    password: string;
    currentPassword?: string;
  }): Promise<{ ashaId: string; displayName: string; villages: string[] }>;
  checkProvisioningStatus?(ashaId: string): Promise<{
    existsInRegister: boolean;
    isProvisioned: boolean;
  }>;
}

const SESSION_KEY = 'swasthya_saathi_auth_session';

function readStorage(storage: Storage | undefined): AuthSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.user?.role || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
    window.sessionStorage.removeItem(SESSION_KEY);
    const target = session.rememberMe ? window.localStorage : window.sessionStorage;
    target.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function clearSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Live backend authentication adapter backed by /v1/data/auth/login (data/ashas.csv).
 */
export class HttpAuthAdapter implements AuthAdapter {
  readonly mode = 'backend_api' as const;
  private readonly explicitBaseUrl?: string;

  constructor(baseUrl?: string) {
    this.explicitBaseUrl = baseUrl ? baseUrl.replace(/\/$/, '') : undefined;
  }

  private getBaseUrl(): string {
    const base = (this.explicitBaseUrl ?? API_CONFIG.dataBaseUrl).replace(/\/$/, '');
    if (!base) {
      throw new AuthServiceError(
        'NOT_CONFIGURED',
        'Local backend server URL is not configured. Tap "Configure Local Server" below to enter your laptop LAN IP (e.g. http://192.168.x.x:8001) or emulator address (http://10.0.2.2:8001).',
      );
    }
    return base;
  }

  async login(credentials: LoginCredentials): Promise<AuthSession> {
    const ashaId = credentials.identifier.trim();
    const ashaName = credentials.password.trim();
    if (!ashaId || !ashaName) {
      throw new AuthServiceError('VALIDATION_ERROR', 'ASHA ID and ASHA Name are required.');
    }

    try {
      const res = await requestJson<AshaLoginOut>(`${this.getBaseUrl()}/v1/data/auth/login`, {
        method: 'POST',
        body: { asha_id: ashaId, asha_name: ashaName },
      });

      const session: AuthSession = {
        user: {
          id: res.user.id,
          identifier: res.user.identifier,
          displayName: res.user.display_name,
          role: res.user.role,
          ashaId: res.user.asha_id,
          assignedVillages: res.user.assigned_villages,
          isDevelopmentPreview: false,
        },
        issuedAt: new Date().toISOString(),
        rememberMe: credentials.rememberMe,
        source: 'backend_api',
      };
      saveSession(session);
      return session;
    } catch (err) {
      if (err instanceof AuthServiceError) {
        throw err;
      }
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          throw new AuthServiceError('NETWORK_ERROR', err.detail);
        }
        if (err.status === 401 || err.status === 404) {
          throw new AuthServiceError('INVALID_CREDENTIALS', err.detail);
        }
        if (err.status === 400 || err.status === 422) {
          throw new AuthServiceError('VALIDATION_ERROR', err.detail);
        }
        throw new AuthServiceError('UNKNOWN_ERROR', err.detail);
      }
      throw new AuthServiceError('UNKNOWN_ERROR', 'Unexpected error while authenticating.');
    }
  }

  async enterPreviewSession(): Promise<AuthSession> {
    throw new AuthServiceError(
      'NOT_CONFIGURED',
      'Preview authentication is disabled when using backend ASHA authentication.',
    );
  }

  async logout(): Promise<void> {
    clearSession();
  }

  restoreSession(): AuthSession | null {
    if (typeof window === 'undefined') return null;
    const session = readStorage(window.localStorage) || readStorage(window.sessionStorage);
    if (session && session.source !== 'backend_api') {
      clearSession();
      return null;
    }
    return session;
  }

  async requestPasswordReset(): Promise<{ accepted: boolean; message: string }> {
    return {
      accepted: false,
      message:
        'ASHA authentication uses your assigned ASHA ID and ASHA Name from the Chandrapuri Block ASHA register (data/ashas.csv). Contact your Block / ANM supervisor if your record needs updating.',
    };
  }
}

/**
 * Production / unconfigured backend adapter.
 * Does NOT invent endpoints or fake authentication.
 */
export class PendingBackendAuthAdapter implements AuthAdapter {
  readonly mode = 'backend_pending' as const;

  async login(_credentials: LoginCredentials): Promise<AuthSession> {
    throw new AuthServiceError(
      'NOT_CONFIGURED',
      'Backend authentication contract is not yet connected. Please connect the shared authentication endpoint before signing in in production.',
    );
  }

  async enterPreviewSession(): Promise<AuthSession> {
    throw new AuthServiceError(
      'NOT_CONFIGURED',
      'Development preview authentication is disabled outside development builds.',
    );
  }

  async logout(): Promise<void> {
    clearSession();
  }

  restoreSession(): AuthSession | null {
    if (typeof window === 'undefined') return null;
    const session = readStorage(window.localStorage) || readStorage(window.sessionStorage);
    if (session && session.source === 'dev_preview' && !API_CONFIG.isDevRuntime) {
      clearSession();
      return null;
    }
    return session;
  }

  async requestPasswordReset(): Promise<{ accepted: boolean; message: string }> {
    throw new AuthServiceError(
      'NOT_CONFIGURED',
      'Password recovery requires the pending backend authentication service.',
    );
  }
}

/**
 * Development-only UI preview adapter.
 * Strictly disabled in production builds (never instantiated when !import.meta.env.DEV).
 * Role is fixed to the confirmed ASHA_WORKER role (never user-selectable at login).
 */
export class DevPreviewAuthAdapter implements AuthAdapter {
  readonly mode = 'dev_preview' as const;

  async login(
    credentials: LoginCredentials,
    options?: { devSimulatedOutcome?: DevAuthPreviewOutcome },
  ): Promise<AuthSession> {
    if (!API_CONFIG.isDevRuntime) {
      throw new AuthServiceError('NOT_CONFIGURED', 'Simulated authentication is disabled in production.');
    }

    await new Promise((resolve) => globalThis.setTimeout(resolve, 420));

    const outcome = options?.devSimulatedOutcome ?? 'success';
    if (outcome === 'network_error') {
      throw new AuthServiceError(
        'NETWORK_ERROR',
        'Simulated network error: unable to reach authentication service.',
      );
    }
    if (outcome === 'invalid_credentials') {
      throw new AuthServiceError(
        'INVALID_CREDENTIALS',
        'Simulated invalid credentials: username/mobile or password was not accepted.',
      );
    }

    const trimmed = credentials.identifier.trim();
    if (!trimmed || !credentials.password) {
      throw new AuthServiceError('VALIDATION_ERROR', 'Username or mobile number and password are required.');
    }

    const session: AuthSession = {
      user: {
        id: 'DEV-PREVIEW-ASHA-096P',
        identifier: trimmed,
        displayName: 'Sunaina Devi (Dev Preview)',
        role: 'ASHA_WORKER',
        ashaId: 'ASHA-096P',
        assignedVillages: ['Amrapur', 'Belwadi Tola'],
        isDevelopmentPreview: true,
      },
      issuedAt: new Date().toISOString(),
      rememberMe: credentials.rememberMe,
      source: 'dev_preview',
    };

    saveSession(session);
    return session;
  }

  async enterPreviewSession(rememberMe = false): Promise<AuthSession> {
    if (!API_CONFIG.isDevRuntime) {
      throw new AuthServiceError('NOT_CONFIGURED', 'Development preview is disabled in production.');
    }
    await new Promise((resolve) => globalThis.setTimeout(resolve, 250));
    const session: AuthSession = {
      user: {
        id: 'DEV-PREVIEW-ASHA-096P',
        identifier: 'asha-preview',
        displayName: 'Sunaina Devi (Dev Preview)',
        role: 'ASHA_WORKER',
        ashaId: 'ASHA-096P',
        assignedVillages: ['Amrapur', 'Belwadi Tola'],
        isDevelopmentPreview: true,
      },
      issuedAt: new Date().toISOString(),
      rememberMe,
      source: 'dev_preview',
    };
    saveSession(session);
    return session;
  }

  async logout(): Promise<void> {
    clearSession();
  }

  restoreSession(): AuthSession | null {
    if (!API_CONFIG.isDevRuntime || typeof window === 'undefined') return null;
    return readStorage(window.localStorage) || readStorage(window.sessionStorage);
  }

  async requestPasswordReset(identifier: string): Promise<{ accepted: boolean; message: string }> {
    await new Promise((resolve) => globalThis.setTimeout(resolve, 300));
    return {
      accepted: false,
      message: `Password reset for "${identifier.trim()}" is not connected to a backend yet. In production, contact your Block / ANM administrator once auth APIs are deployed.`,
    };
  }
}
