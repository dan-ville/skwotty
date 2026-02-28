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

export async function initDatabase(deviceUserId: string): Promise<AsyncDatabase> {
  if (asyncDb) return asyncDb;

  db = await SQLite.openDatabaseAsync("skwotty.db");
  asyncDb = createExpoSQLiteAdapter(db);

  await initAsyncLocalDatabase(asyncDb, { deviceUserId });

  return asyncDb;
}

export function getDatabase(): AsyncDatabase {
  if (!asyncDb) throw new Error("Database not initialized. Call initDatabase() first.");
  return asyncDb;
}
