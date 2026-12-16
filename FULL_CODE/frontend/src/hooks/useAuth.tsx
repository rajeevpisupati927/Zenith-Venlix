import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AuthSession, AuthUser, LoginCredentials } from '../types/domain';
import { DevAuthPreviewOutcome } from '../services/auth/authAdapter';
import { authService } from '../services/auth/authService';

interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isDevPreviewEnabled: boolean;
  isOfflineSqliteAuth: boolean;
  isLoading: boolean;
  login: (
    credentials: LoginCredentials,
    options?: { devSimulatedOutcome?: DevAuthPreviewOutcome },
  ) => Promise<AuthSession>;
  enterPreviewSession: (rememberMe?: boolean) => Promise<AuthSession>;
  logout: () => Promise<void>;
  requestPasswordReset: (identifier: string) => Promise<{ accepted: boolean; message: string }>;
  provisionAccount: (params: {
    ashaId: string;
    ashaName: string;
    password: string;
    currentPassword?: string;
  }) => Promise<{ ashaId: string; displayName: string; villages: string[] }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(() => authService.restoreSession());
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void authService.restoreSessionAsync().then((restored) => {
      if (active) {
        setSession(restored);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (
      credentials: LoginCredentials,
      options?: { devSimulatedOutcome?: DevAuthPreviewOutcome },
    ) => {
      setIsLoading(true);
      try {
        const next = await authService.login(credentials, options);
        setSession(next);
        return next;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const enterPreviewSession = useCallback(async (rememberMe = false) => {
    setIsLoading(true);
    try {
      const next = await authService.enterPreviewSession(rememberMe);
      setSession(next);
      return next;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await authService.logout();
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestPasswordReset = useCallback((identifier: string) => {
    return authService.requestPasswordReset(identifier);
  }, []);

  const provisionAccount = useCallback(
    (params: { ashaId: string; ashaName: string; password: string; currentPassword?: string }) => {
      return authService.provisionAccount(params);
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.user),
      isDevPreviewEnabled: authService.isDevPreviewEnabled,
      isOfflineSqliteAuth: authService.isOfflineSqliteAuth,
      isLoading,
      login,
      enterPreviewSession,
      logout,
      requestPasswordReset,
      provisionAccount,
    }),
    [session, isLoading, login, enterPreviewSession, logout, requestPasswordReset, provisionAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
