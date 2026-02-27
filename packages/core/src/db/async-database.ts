/**
 * Platform-agnostic async SQLite interface.
 * Implemented by SQLocal (web) and expo-sqlite (mobile).
 */
export interface AsyncDatabase {
  /** Execute SQL that returns no rows (INSERT, UPDATE, DELETE, CREATE) */
  execute(sql: string, params?: unknown[]): Promise<void>

  /** Execute SQL that returns multiple rows */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>

  /** Execute SQL that returns a single row or null */
  queryFirst<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>

  /** Execute multiple statements in a transaction */
  transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T>
}
