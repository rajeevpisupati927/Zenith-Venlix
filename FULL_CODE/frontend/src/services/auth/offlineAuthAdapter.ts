/**
 * Offline ASHA Authentication Adapter (Rajeev Phase 7).
 * - Zero internet / external IdP / FastAPI dependency.
 * - Verifies accounts strictly against locally imported SQLite `asha` & `asha_credentials`.
 * - Hashes credentials with PBKDF2-HMAC-SHA256 (100,000 iterations, random 16-byte salt).
 * - Persists sessions in Capacitor Preferences (Android SharedPreferences) + WebStorage
 *   with explicit session expiry so auth survives force-stop and phone restart.
 */

import { Preferences } from '@capacitor/preferences';
import {
  AuthServiceError,
  AuthSession,
  LoginCredentials,
} from '../../types/domain';
import { ensureOfflineDatabaseReady } from '../../storage/offlineBootstrap';
import { SqliteDatabase } from '../../storage/sqliteDriver';
import { AuthAdapter } from './authAdapter';

export const OFFLINE_HASH_ALGORITHM = 'PBKDF2-SHA256';
export const OFFLINE_PBKDF2_ITERATIONS = 100_000;
export const SESSION_TTL_STANDARD_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const PREF_SESSION_KEY = 'swasthya_saathi_offline_auth_session_v1';
const WEB_SESSION_KEY = 'swasthya_saathi_auth_session';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getCryptoSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new AuthServiceError(
      'UNKNOWN_ERROR',
      'WebCrypto SubtleCrypto is unavailable in this runtime for secure password hashing.',
    );
  }
  return subtle;
}

export function generateSaltHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashPasswordPbkdf2(
  password: string,
  saltHex: string,
  iterations: number = OFFLINE_PBKDF2_ITERATIONS,
): Promise<string> {
  const subtle = getCryptoSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = saltBytes.buffer.slice(
    saltBytes.byteOffset,
    saltBytes.byteOffset + saltBytes.byteLength,
  ) as ArrayBuffer;
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derived));
}

export function isSessionValid(session: AuthSession | null, nowMs: number = Date.now()): boolean {
  if (!session?.user?.id || !session?.user?.role) return false;
  if (session.source !== 'offline_sqlite') return false;
  if (!session.expiresAt) return false;
  const expMs = Date.parse(session.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= nowMs) return false;
  return true;
}

function readWebStorageSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = storage?.getItem(WEB_SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as AuthSession;
      if (isSessionValid(parsed)) {
        return parsed;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

function writeWebStorageSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WEB_SESSION_KEY);
    window.sessionStorage.removeItem(WEB_SESSION_KEY);
    const target = session.rememberMe ? window.localStorage : window.sessionStorage;
    target.setItem(WEB_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

function clearWebStorageSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WEB_SESSION_KEY);
    window.sessionStorage.removeItem(WEB_SESSION_KEY);
  } catch {
    // Ignore
  }
}

interface AshaDbRow {
  asha_id: string;
  asha_name: string;
  villages_json: string;
}

interface CredentialDbRow {
  asha_id: string;
  password_hash: string;
  password_salt: string;
  hash_algorithm: string;
  iterations: number;
  is_active: number;
}

export class OfflineSqliteAuthAdapter implements AuthAdapter {
  readonly mode = 'offline_sqlite' as const;
  private readonly customDb?: SqliteDatabase;

  constructor(customDb?: SqliteDatabase) {
    this.customDb = customDb;
  }

  private async getDb(): Promise<SqliteDatabase> {
    if (this.customDb) return this.customDb;
    const { db } = await ensureOfflineDatabaseReady();
    return db;
  }

  /**
   * Provisions or updates a local ASHA worker credential on this device.
   * Requires matching ASHA ID and registered ASHA Name in SQLite `asha` table.
   * Never stores plaintext passwords; persists only salted PBKDF2-SHA256 hash.
   */
  async provisionAccount(params: {
    ashaId: string;
    ashaName: string;
    password: string;
    currentPassword?: string;
  }): Promise<{ ashaId: string; displayName: string; villages: string[] }> {
    const aidInput = params.ashaId.trim();
    const nameInput = params.ashaName.trim().replace(/\s+/g, ' ').toLowerCase();
    const pwd = params.password;

    if (!aidInput || !nameInput) {
      throw new AuthServiceError('VALIDATION_ERROR', 'ASHA ID and registered ASHA Name are required.');
    }
    if (!pwd || pwd.length < 6) {
      throw new AuthServiceError('VALIDATION_ERROR', 'Local password must be at least 6 characters.');
    }

    const db = await this.getDb();
    const ashaRows = await db.query<AshaDbRow>(
      `SELECT asha_id, asha_name, villages_json FROM asha WHERE LOWER(asha_id) = LOWER(?);`,
      [aidInput],
    );
    if (ashaRows.length === 0) {
      throw new AuthServiceError(
        'INVALID_CREDENTIALS',
        'ASHA ID was not found in the local Chandrapuri Block register.',
      );
    }

    const asha = ashaRows[0];
    const expectedName = asha.asha_name.trim().replace(/\s+/g, ' ').toLowerCase();
    if (expectedName !== nameInput) {
      throw new AuthServiceError(
        'INVALID_CREDENTIALS',
        'Registered ASHA Name does not match this ASHA ID.',
      );
    }

    // Security guard: if this ASHA already activated a local credential on this phone,
    // require verification of the existing password rather than silently overwriting it.
    const existingCreds = await db.query<CredentialDbRow>(
      `SELECT asha_id, password_hash, password_salt, hash_algorithm, iterations, is_active
       FROM asha_credentials WHERE asha_id = ?;`,
      [asha.asha_id],
    );
    if (existingCreds.length > 0 && existingCreds[0].is_active) {
      const curr = params.currentPassword ?? '';
      if (!curr) {
        throw new AuthServiceError(
          'INVALID_CREDENTIALS',
          `Account ${asha.asha_id} is already activated on this device. Enter your current local password to update it.`,
        );
      }
      const prevHash = await hashPasswordPbkdf2(
        curr,
        existingCreds[0].password_salt,
        Number(existingCreds[0].iterations) || OFFLINE_PBKDF2_ITERATIONS,
      );
      if (!constantTimeEqualHex(prevHash, existingCreds[0].password_hash)) {
        throw new AuthServiceError(
          'INVALID_CREDENTIALS',
          'Current local password is incorrect. Existing credential was not changed.',
        );
      }
    }

    const salt = generateSaltHex(16);
    const hash = await hashPasswordPbkdf2(pwd, salt, OFFLINE_PBKDF2_ITERATIONS);
    const nowIso = new Date().toISOString();

    await db.transaction(async () => {
      await db.run(
        `INSERT INTO asha_credentials (
           asha_id, password_hash, password_salt, hash_algorithm, iterations,
           is_active, provisioned_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(asha_id) DO UPDATE SET
           password_hash = excluded.password_hash,
           password_salt = excluded.password_salt,
           hash_algorithm = excluded.hash_algorithm,
           iterations = excluded.iterations,
           is_active = 1,
           updated_at = excluded.updated_at;`,
        [
          asha.asha_id,
          hash,
          salt,
          OFFLINE_HASH_ALGORITHM,
          OFFLINE_PBKDF2_ITERATIONS,
          nowIso,
          nowIso,
        ],
      );
    });

    return {
      ashaId: asha.asha_id,
      displayName: asha.asha_name,
      villages: JSON.parse(asha.villages_json) as string[],
    };
  }

  async checkProvisioningStatus(ashaId: string): Promise<{
    existsInRegister: boolean;
    isProvisioned: boolean;
  }> {
    const clean = ashaId.trim();
    if (!clean) return { existsInRegister: false, isProvisioned: false };
    const db = await this.getDb();
    const ashas = await db.query<{ asha_id: string }>(
      `SELECT asha_id FROM asha WHERE LOWER(asha_id) = LOWER(?);`,
      [clean],
    );
    if (ashas.length === 0) {
      return { existsInRegister: false, isProvisioned: false };
    }
    const creds = await db.query<{ asha_id: string }>(
      `SELECT asha_id FROM asha_credentials WHERE asha_id = ? AND is_active = 1;`,
      [ashas[0].asha_id],
    );
    return { existsInRegister: true, isProvisioned: creds.length > 0 };
  }

  async login(credentials: LoginCredentials): Promise<AuthSession> {
    const ashaIdInput = credentials.identifier.trim();
    const password = credentials.password;

    if (!ashaIdInput || !password) {
      throw new AuthServiceError('VALIDATION_ERROR', 'ASHA ID and password are required.');
    }

    const db = await this.getDb();
    const ashaRows = await db.query<AshaDbRow>(
      `SELECT asha_id, asha_name, villages_json FROM asha WHERE LOWER(asha_id) = LOWER(?);`,
      [ashaIdInput],
    );
    if (ashaRows.length === 0) {
      throw new AuthServiceError('INVALID_CREDENTIALS', 'Invalid ASHA ID or password.');
    }
    const asha = ashaRows[0];

    const credRows = await db.query<CredentialDbRow>(
      `SELECT asha_id, password_hash, password_salt, hash_algorithm, iterations, is_active
       FROM asha_credentials WHERE asha_id = ?;`,
      [asha.asha_id],
    );
    if (credRows.length === 0) {
      throw new AuthServiceError(
        'ACCOUNT_NOT_PROVISIONED',
        `Account ${asha.asha_id} is not activated on this phone yet. Open "Activate ASHA Account" below to set your offline password.`,
      );
    }

    const cred = credRows[0];
    if (!cred.is_active) {
      throw new AuthServiceError('INVALID_CREDENTIALS', 'This ASHA account is inactive on this device.');
    }

    const computedHash = await hashPasswordPbkdf2(
      password,
      cred.password_salt,
      Number(cred.iterations) || OFFLINE_PBKDF2_ITERATIONS,
    );

    if (!constantTimeEqualHex(computedHash, cred.password_hash)) {
      throw new AuthServiceError('INVALID_CREDENTIALS', 'Invalid ASHA ID or password.');
    }

    const nowMs = Date.now();
    const ttl = credentials.rememberMe ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_STANDARD_MS;
    const session: AuthSession = {
      user: {
        id: asha.asha_id,
        identifier: asha.asha_id,
        displayName: asha.asha_name,
        role: 'ASHA_WORKER',
        ashaId: asha.asha_id,
        assignedVillages: JSON.parse(asha.villages_json) as string[],
        isDevelopmentPreview: false,
      },
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttl).toISOString(),
      rememberMe: credentials.rememberMe,
      source: 'offline_sqlite',
    };

    writeWebStorageSession(session);
    try {
      await Preferences.set({ key: PREF_SESSION_KEY, value: JSON.stringify(session) });
    } catch {
      // Preferences fallback already handled via WebStorage in test/web environments
    }

    return session;
  }

  async enterPreviewSession(): Promise<AuthSession> {
    throw new AuthServiceError(
      'NOT_CONFIGURED',
      'Preview authentication is disabled in offline SQLite mode.',
    );
  }

  async logout(): Promise<void> {
    clearWebStorageSession();
    try {
      await Preferences.remove({ key: PREF_SESSION_KEY });
    } catch {
      // Ignore
    }
  }

  restoreSession(): AuthSession | null {
    const session = readWebStorageSession();
    if (!session) {
      clearWebStorageSession();
      return null;
    }
    return session;
  }

  async restoreSessionAsync(): Promise<AuthSession | null> {
    try {
      const { value } = await Preferences.get({ key: PREF_SESSION_KEY });
      if (value) {
        const parsed = JSON.parse(value) as AuthSession;
        if (isSessionValid(parsed)) {
          writeWebStorageSession(parsed);
          return parsed;
        }
        // Expired or invalid session -> purge cleanly
        await this.logout();
        return null;
      }
    } catch {
      // Fall back to web storage
    }

    const webSession = readWebStorageSession();
    if (webSession && isSessionValid(webSession)) {
      return webSession;
    }
    await this.logout();
    return null;
  }

  async requestPasswordReset(): Promise<{ accepted: boolean; message: string }> {
    return {
      accepted: false,
      message:
        'Offline device authentication is stored locally in encrypted-at-OS-level app SQLite using salted PBKDF2 hashes. Use "Activate / Reset Local Account" with your registered ASHA ID and ASHA Name from the Chandrapuri Block register.',
    };
  }
}
