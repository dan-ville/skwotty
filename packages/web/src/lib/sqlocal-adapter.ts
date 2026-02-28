/**
 * SQLocal AsyncDatabase adapter.
 * Wraps SQLocal's async API to conform to @skwotty/core's AsyncDatabase interface.
 */
import type { SQLocal, RawResultData } from "sqlocal"
import type { AsyncDatabase } from "@skwotty/core"

/**
 * Convert SQLocal's raw {columns, rows} format into an array of objects
 * with named keys matching the column names.
 */
function zipColumnsAndRows(result: RawResultData): Record<string, unknown>[] {
  if (!result?.columns || !result?.rows) return []
  const { columns, rows } = result
  return (rows as unknown[][]).map((row) => {
    const obj: Record<string, unknown> = {}
    for (let i = 0; i < columns.length; i++) {
      obj[columns[i]] = row[i]
    }
    return obj
  })
}

export function createSQLocalAdapter(sq: SQLocal): AsyncDatabase {
  return {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      await sq.exec(sql, params ?? [], "run")
    },

    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      const result = await sq.exec(sql, params ?? [], "all")
      return zipColumnsAndRows(result) as T[]
    },

    async queryFirst<T>(sql: string, params?: unknown[]): Promise<T | null> {
      const result = await sq.exec(sql, params ?? [], "all")
      const rows = zipColumnsAndRows(result)
      return (rows[0] as T) ?? null
    },

    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      // Use SQLocal's built-in transaction support for proper locking
      const tx = await sq.beginTransaction()
      try {
        // Create an adapter that routes through the transaction
        const txDb: AsyncDatabase = {
          async execute(sql: string, params?: unknown[]): Promise<void> {
            await tx.query({ sql, params: params ?? [] })
          },
          async query<T2>(sql: string, params?: unknown[]): Promise<T2[]> {
            const rows = await tx.query<T2 & Record<string, any>>({ sql, params: params ?? [] })
            return rows as T2[]
          },
          async queryFirst<T2>(sql: string, params?: unknown[]): Promise<T2 | null> {
            const rows = await tx.query<T2 & Record<string, any>>({ sql, params: params ?? [] })
            return (rows[0] as T2) ?? null
          },
          async transaction<T2>(innerFn: (db: AsyncDatabase) => Promise<T2>): Promise<T2> {
            // Nested transactions aren't supported; just run in the same tx
            return innerFn(txDb)
          },
        }
        const result = await fn(txDb)
        await tx.commit()
        return result
      } catch (e) {
        await tx.rollback()
        throw e
      }
    },
  }
}
