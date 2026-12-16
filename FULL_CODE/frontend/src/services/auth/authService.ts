import { AuthSession, LoginCredentials } from '../../types/domain';
import { API_CONFIG } from '../api/apiConfig';
import {
  AuthAdapter,
  DevAuthPreviewOutcome,
  DevPreviewAuthAdapter,
  HttpAuthAdapter,
} from './authAdapter';
import { OfflineSqliteAuthAdapter } from './offlineAuthAdapter';

class AuthService {
  private adapter: AuthAdapter;

  constructor() {
    const authMode = API_CONFIG.isDevRuntime
      ? (import.meta.env.VITE_AUTH_SOURCE_MODE as string | undefined)
      : undefined;

    if (authMode === 'dev_preview' && API_CONFIG.isDevRuntime) {
      this.adapter = new DevPreviewAuthAdapter();
    } else if (authMode === 'backend_api' && API_CONFIG.isDevRuntime) {
      this.adapter = new HttpAuthAdapter();
    } else {
      this.adapter = new OfflineSqliteAuthAdapter();
    }
  }

  get isDevPreviewEnabled(): boolean {
    return API_CONFIG.isDevRuntime && this.adapter.mode === 'dev_preview';
  }

  get isOfflineSqliteAuth(): boolean {
    return this.adapter.mode === 'offline_sqlite';
  }

  getAdapterMode(): AuthAdapter['mode'] {
    return this.adapter.mode;
  }

  setAdapter(adapter: AuthAdapter): void {
    this.adapter = adapter;
  }

  restoreSession(): AuthSession | null {
    return this.adapter.restoreSession();
  }

  async restoreSessionAsync(): Promise<AuthSession | null> {
    if (this.adapter.restoreSessionAsync) {
      return this.adapter.restoreSessionAsync();
    }
    return this.adapter.restoreSession();
  }

  login(
    credentials: LoginCredentials,
    options?: { devSimulatedOutcome?: DevAuthPreviewOutcome },
  ): Promise<AuthSession> {
    return this.adapter.login(credentials, options);
  }

  enterPreviewSession(rememberMe?: boolean): Promise<AuthSession> {
    return this.adapter.enterPreviewSession(rememberMe);
  }

  logout(): Promise<void> {
    return this.adapter.logout();
  }

  requestPasswordReset(identifier: string): Promise<{ accepted: boolean; message: string }> {
    return this.adapter.requestPasswordReset(identifier);
  }

  async provisionAccount(params: {
    ashaId: string;
    ashaName: string;
    password: string;
    currentPassword?: string;
  }): Promise<{ ashaId: string; displayName: string; villages: string[] }> {
    if (!this.adapter.provisionAccount) {
      throw new Error('Local account provisioning is only supported in offline SQLite mode.');
    }
    return this.adapter.provisionAccount(params);
  }

  async checkProvisioningStatus(ashaId: string): Promise<{
    existsInRegister: boolean;
    isProvisioned: boolean;
  }> {
    if (!this.adapter.checkProvisioningStatus) {
      return { existsInRegister: false, isProvisioned: false };
    }
    return this.adapter.checkProvisioningStatus(ashaId);
  }
}

export const authService = new AuthService();
