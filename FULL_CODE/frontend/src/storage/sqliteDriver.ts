/**
 * Cross-platform SQLite driver abstraction:
 * - Native Android: @capacitor-community/sqlite (persistent SQLite file on device)
 * - Web / Node Vitest: sql.js (real SQLite WASM engine for browser & parity tests)
 */

import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { CURRENT_SCHEMA_VERSION, SCHEMA_MIGRATIONS } from './schema';

export type SqlValue = string | number | null;

export interface SqlRunResult {
  changes: number;
}

export interface SqliteDatabase {
  readonly driverName: 'capacitor-sqlite' | 'sql.js';
  execute(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<SqlRunResult>;
  query<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  integrityCheck(): Promise<{ ok: boolean; details: string[] }>;
  close(): Promise<void>;
}

const DB_NAME = 'swasthya_saathi';

class CapacitorSqliteDatabase implements SqliteDatabase {
  readonly driverName = 'capacitor-sqlite' as const;
  private db: SQLiteDBConnection;
  private inTransaction = false;

  constructor(db: SQLiteDBConnection) {
    this.db = db;
  }

  async execute(sql: string): Promise<void> {
    await this.db.execute(sql, false);
  }

  async run(sql: string, params: SqlValue[] = []): Promise<SqlRunResult> {
    const res = await this.db.run(sql, params, false);
    return { changes: res.changes?.changes ?? 0 };
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    const res = await this.db.query(sql, params);
    return (res.values ?? []) as T[];
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    await this.db.beginTransaction();
    try {
      const out = await fn();
      await this.db.commitTransaction();
      return out;
    } catch (err) {
      try {
        await this.db.rollbackTransaction();
      } catch {
        // Ignore rollback failure after original error
      }
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  async integrityCheck(): Promise<{ ok: boolean; details: string[] }> {
    const rows = await this.query<{ integrity_check?: string }>('PRAGMA integrity_check;');
    const details = rows.map((r) => String(r.integrity_check ?? Object.values(r)[0] ?? ''));
    const ok = details.length > 0 && details.every((d) => d.toLowerCase() === 'ok');
    return { ok, details };
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

class SqlJsDatabase implements SqliteDatabase {
  readonly driverName = 'sql.js' as const;
  private db: import('sql.js').Database;
  private inTransaction = false;

  constructor(db: import('sql.js').Database) {
    this.db = db;
  }

  async execute(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async run(sql: string, params: SqlValue[] = []): Promise<SqlRunResult> {
    this.db.run(sql, params);
    return { changes: this.db.getRowsModified() };
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    this.db.exec('BEGIN TRANSACTION;');
    try {
      const out = await fn();
      this.db.exec('COMMIT;');
      return out;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback error
      }
      throw err;
    } finally {
      this.inTransaction = false;
    }
  }

  async integrityCheck(): Promise<{ ok: boolean; details: string[] }> {
    const rows = await this.query<Record<string, unknown>>('PRAGMA integrity_check;');
    const details = rows.map((r) => String(Object.values(r)[0] ?? ''));
    const ok = details.length > 0 && details.every((d) => d.toLowerCase() === 'ok');
    return { ok, details };
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

export async function runMigrations(db: SqliteDatabase): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON;');
  await db.execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );`,
  );

  const appliedRows = await db.query<{ version: number }>('SELECT version FROM schema_migrations;');
  const applied = new Set(appliedRows.map((r) => Number(r.version)));

  for (const mig of SCHEMA_MIGRATIONS) {
    if (applied.has(mig.version)) continue;
    await db.transaction(async () => {
      for (const stmt of mig.statements) {
        await db.execute(stmt);
      }
      await db.run(
        'INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
        [mig.version, mig.name, new Date().toISOString()],
      );
    });
  }
}

let sharedDbPromise: Promise<SqliteDatabase> | null = null;
let sqliteConn: SQLiteConnection | null = null;

async function openDatabaseInternal(): Promise<SqliteDatabase> {
  let db: SqliteDatabase;

  if (Capacitor.isNativePlatform()) {
    sqliteConn = sqliteConn ?? new SQLiteConnection(CapacitorSQLite);
    const upgrades = SCHEMA_MIGRATIONS.filter((m) => m.version > 1).map((m) => ({
      toVersion: m.version,
      statements: m.statements,
    }));
    if (upgrades.length > 0) {
      await sqliteConn.addUpgradeStatement(DB_NAME, upgrades);
    }
    const consistency = await sqliteConn.checkConnectionsConsistency();
    const isConn = (await sqliteConn.isConnection(DB_NAME, false)).result;
    const nativeDb =
      consistency.result && isConn
        ? await sqliteConn.retrieveConnection(DB_NAME, false)
        : await sqliteConn.createConnection(DB_NAME, false, 'no-encryption', CURRENT_SCHEMA_VERSION, false);
    await nativeDb.open();
    db = new CapacitorSqliteDatabase(nativeDb);
  } else {
    const { default: initSqlJs } = await import('sql.js');
    const isBrowser = typeof window !== 'undefined';
    const SQL = await initSqlJs(
      isBrowser ? { locateFile: (file: string) => `/${file}` } : undefined,
    );
    db = new SqlJsDatabase(new SQL.Database());
  }

  await runMigrations(db);
  return db;
}

export async function getOfflineDatabase(): Promise<SqliteDatabase> {
  if (!sharedDbPromise) {
    sharedDbPromise = openDatabaseInternal().catch((err) => {
      sharedDbPromise = null;
      throw err;
    });
  }
  return sharedDbPromise;
}

/**
 * Create an isolated sql.js database instance for unit/integration tests.
 */
export async function createInMemoryTestDatabase(): Promise<SqliteDatabase> {
  const { default: initSqlJs } = await import('sql.js');
  const SQL = await initSqlJs();
  const db = new SqlJsDatabase(new SQL.Database());
  await runMigrations(db);
  return db;
}
