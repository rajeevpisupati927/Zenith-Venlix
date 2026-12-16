import { AuthSession, LoginCredentials } from '../../types/domain';
import { API_CONFIG } from '../api/apiConfig';
import {
  AuthAdapter,
  DevAuthPreviewOutcome,
  DevPreviewAuthAdapter,
  PendingBackendAuthAdapter,
} from './authAdapter';

class AuthService {
  private adapter: AuthAdapter;

  constructor() {
    this.adapter = API_CONFIG.isDevRuntime
      ? new DevPreviewAuthAdapter()
      : new PendingBackendAuthAdapter();
  }

  get isDevPreviewEnabled(): boolean {
    return API_CONFIG.isDevRuntime && this.adapter.mode === 'dev_preview';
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
}

export const authService = new AuthService();
