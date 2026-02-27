import Database from "better-sqlite3"
import type { AsyncDatabase } from "../async-database"

export function createTestDatabase(): AsyncDatabase {
  const sqlite = new Database(":memory:")
  sqlite.pragma("foreign_keys = ON")

  return {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      sqlite.prepare(sql).run(...(params ?? []))
    },
    async query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
      return sqlite.prepare(sql).all(...(params ?? [])) as T[]
    },
    async queryFirst<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null> {
      return (sqlite.prepare(sql).get(...(params ?? [])) as T) ?? null
    },
    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      sqlite.exec("BEGIN")
      try {
        const adapter: AsyncDatabase = {
          async execute(sql: string, params?: unknown[]): Promise<void> {
            sqlite.prepare(sql).run(...(params ?? []))
          },
          async query<T2 = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T2[]> {
            return sqlite.prepare(sql).all(...(params ?? [])) as T2[]
          },
          async queryFirst<T2 = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T2 | null> {
            return (sqlite.prepare(sql).get(...(params ?? [])) as T2) ?? null
          },
          async transaction(): Promise<never> {
            throw new Error("Nested transactions not supported in tests")
          },
        }
        const result = await fn(adapter)
        sqlite.exec("COMMIT")
        return result
      } catch (e) {
        sqlite.exec("ROLLBACK")
        throw e
      }
    },
  }
}
