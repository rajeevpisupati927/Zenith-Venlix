/**
 * Coordinates one-time SQLite database initialization and offline data package import.
 */

import {
  importOfflineDataPackageIfNeeded,
  loadBundledOfflinePackage,
  OfflineDataPackage,
  PackageImportResult,
} from './dataPackageImporter';
import { getOfflineDatabase, SqliteDatabase } from './sqliteDriver';

let bootstrapPromise: Promise<{ db: SqliteDatabase; importResult: PackageImportResult }> | null = null;

export async function ensureOfflineDatabaseReady(): Promise<{
  db: SqliteDatabase;
  importResult: PackageImportResult;
}> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const db = await getOfflineDatabase();
      const pkg = await loadBundledOfflinePackage();
      const importResult = await importOfflineDataPackageIfNeeded(db, pkg);
      return { db, importResult };
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}

export async function initializeOfflineDatabaseWithPackage(
  db: SqliteDatabase,
  pkg: OfflineDataPackage,
  operationalDateIso?: string,
): Promise<PackageImportResult> {
  return importOfflineDataPackageIfNeeded(db, pkg, operationalDateIso);
}
