import * as SQLite from "expo-sqlite";
import type { AsyncDatabase } from "@skwotty/core";
import { initAsyncLocalDatabase } from "@skwotty/core";

let db: SQLite.SQLiteDatabase | null = null;
let asyncDb: AsyncDatabase | null = null;

function createExpoSQLiteAdapter(sqliteDb: SQLite.SQLiteDatabase): AsyncDatabase {
  return {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      await sqliteDb.runAsync(sql, ...(params || []));
    },
    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      const result = await sqliteDb.getAllAsync(sql, ...(params || []));
      return result as T[];
    },
    async queryFirst<T>(sql: string, params?: unknown[]): Promise<T | null> {
      const result = await sqliteDb.getFirstAsync(sql, ...(params || []));
      return (result as T) ?? null;
    },
    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      return await sqliteDb.withTransactionAsync(async () => {
        return await fn(createExpoSQLiteAdapter(sqliteDb));
      });
    },
  };
}

async function runMigrationsAsync(sqliteDb: SQLite.SQLiteDatabase): Promise<void> {
  // Check current schema version
  try {
    const result = await sqliteDb.getFirstAsync<{ version: number }>(
      "SELECT MAX(version) as version FROM _schema_version"
    );
    const currentVersion = result?.version ?? 0;

    if (currentVersion < 4) {
      await sqliteDb.runAsync(
        `ALTER TABLE workout_sets ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0`
      );
      await sqliteDb.runAsync(
        `INSERT INTO _schema_version (version) VALUES (4)`
      );
      console.log("Applied migration v4: skipped column on workout_sets");
    }
  } catch (e) {
    // _schema_version table doesn't exist yet; will be created by initAsyncLocalDatabase
    console.log("Migration check skipped (schema not yet initialized)");
  }
}

export async function initDatabase(deviceUserId: string): Promise<AsyncDatabase> {
  if (asyncDb) return asyncDb;

  db = await SQLite.openDatabaseAsync("skwotty.db");
  asyncDb = createExpoSQLiteAdapter(db);

  await initAsyncLocalDatabase(asyncDb, { deviceUserId });

  // Run migrations after base schema is initialized
  await runMigrationsAsync(db);

  return asyncDb;
}

export function getDatabase(): AsyncDatabase {
  if (!asyncDb) throw new Error("Database not initialized. Call initDatabase() first.");
  return asyncDb;
}
