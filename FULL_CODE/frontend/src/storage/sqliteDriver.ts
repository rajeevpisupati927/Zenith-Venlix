/**
 * Cross-platform SQLite driver abstraction:
 * - Native Android: @capacitor-community/sqlite (persistent SQLite file on device)
 * - Web / Node Vitest: sql.js (real SQLite WASM engine for browser & parity tests)
 */

import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import {
  CANONICAL_REQUIRED_TABLES,
  ColumnMigration,
  CURRENT_SCHEMA_VERSION,
  SCHEMA_MIGRATIONS,
} from './schema';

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
  private txTail: Promise<void> = Promise.resolve();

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
    const prev = this.txTail;
    let release!: () => void;
    this.txTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    try {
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
      }
    } finally {
      release();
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
  private txTail: Promise<void> = Promise.resolve();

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
    const prev = this.txTail;
    let release!: () => void;
    this.txTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    try {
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
      }
    } finally {
      release();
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

async function getExistingTables(db: SqliteDatabase): Promise<Set<string>> {
  const rows = await db.query<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';`,
  );
  return new Set(rows.map((r) => String(r.name)));
}

async function getTableColumns(db: SqliteDatabase, table: string): Promise<Set<string>> {
  const safeTable = table.replace(/[^a-zA-Z0-9_]/g, '');
  const rows = await db.query<{ name: string }>(`PRAGMA table_info("${safeTable}");`);
  return new Set(rows.map((r) => String(r.name)));
}

async function applyColumnMigrations(
  db: SqliteDatabase,
  columns: ColumnMigration[],
): Promise<void> {
  const existingTables = await getExistingTables(db);
  for (const colMig of columns) {
    if (!existingTables.has(colMig.table)) {
      throw new Error(
        `SQLite schema migration failed: required table '${colMig.table}' does not exist before adding column '${colMig.column}'.`,
      );
    }
    const existingCols = await getTableColumns(db, colMig.table);
    if (!existingCols.has(colMig.column)) {
      await db.execute(`ALTER TABLE "${colMig.table}" ADD COLUMN ${colMig.definition};`);
    }
  }
}

export async function validateCanonicalSchema(db: SqliteDatabase): Promise<void> {
  const tables = await getExistingTables(db);
  for (const [table, requiredCols] of Object.entries(CANONICAL_REQUIRED_TABLES)) {
    if (!tables.has(table)) {
      throw new Error(`SQLite schema validation failed: missing required table '${table}'.`);
    }
    const cols = await getTableColumns(db, table);
    for (const reqCol of requiredCols) {
      if (!cols.has(reqCol)) {
        throw new Error(
          `SQLite schema validation failed: missing required column '${table}.${reqCol}'.`,
        );
      }
    }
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

  const sortedMigrations = [...SCHEMA_MIGRATIONS].sort((a, b) => a.version - b.version);

  // Repair guard: detect any missing canonical table OR missing canonical column
  // (e.g., from an interrupted partial migration) without wiping user rows.
  const existingTablesBefore = await getExistingTables(db);
  let needsSchemaRepair = Object.keys(CANONICAL_REQUIRED_TABLES).some(
    (tbl) => !existingTablesBefore.has(tbl),
  );
  if (!needsSchemaRepair) {
    for (const [tbl, reqCols] of Object.entries(CANONICAL_REQUIRED_TABLES)) {
      const actualCols = await getTableColumns(db, tbl);
      if (reqCols.some((c) => !actualCols.has(c))) {
        needsSchemaRepair = true;
        break;
      }
    }
  }

  for (const mig of sortedMigrations) {
    const shouldRun = !applied.has(mig.version) || needsSchemaRepair;
    if (!shouldRun) continue;

    await db.transaction(async () => {
      for (const stmt of mig.statements) {
        await db.execute(stmt);
      }
      if (mig.addColumns && mig.addColumns.length > 0) {
        await applyColumnMigrations(db, mig.addColumns);
      }
      await db.run(
        'INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
        [mig.version, mig.name, new Date().toISOString()],
      );
    });
  }

  // Explicitly validate canonical tables and columns; never silently ignore missing schema.
  await validateCanonicalSchema(db);
  await db.execute(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
}

let sharedDbPromise: Promise<SqliteDatabase> | null = null;
let sqliteConn: SQLiteConnection | null = null;

async function openDatabaseInternal(): Promise<SqliteDatabase> {
  let db: SqliteDatabase;

  if (Capacitor.isNativePlatform()) {
    // Migrations run transactionally and column-safely inside runMigrations(db)
    // rather than CapacitorSQLite.addUpgradeStatement, which runs blind ALTER TABLE on PRAGMA user_version=0.
    sqliteConn = sqliteConn ?? new SQLiteConnection(CapacitorSQLite);
    const consistency = await sqliteConn.checkConnectionsConsistency();
    const isConn = (await sqliteConn.isConnection(DB_NAME, false)).result;
    const nativeDb =
      consistency.result && isConn
        ? await sqliteConn.retrieveConnection(DB_NAME, false)
        : await sqliteConn.createConnection(
            DB_NAME,
            false,
            'no-encryption',
            CURRENT_SCHEMA_VERSION,
            false,
          );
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

/** Create an unmigrated raw sql.js database so migration tests can seed legacy v1/v2/broken schemas. */
export async function createRawTestDatabaseWithoutMigrations(): Promise<SqliteDatabase> {
  const { default: initSqlJs } = await import('sql.js');
  const SQL = await initSqlJs();
  return new SqlJsDatabase(new SQL.Database());
}
