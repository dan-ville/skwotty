/**
 * @subframe7536/sqlite-wasm AsyncDatabase adapter.
 * Wraps the sqlite-wasm run() function to conform to @skwotty/core's AsyncDatabase interface.
 *
 * wa-sqlite's async WASM module does not support concurrent calls — each db.run()
 * must complete before the next starts. This adapter serializes all access through
 * a simple promise queue.
 */
import type { AsyncDatabase } from "@skwotty/core"
import type { SQLiteDB } from "@subframe7536/sqlite-wasm"

function createQueue() {
  let pending = Promise.resolve()
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const next = pending.then(fn, fn)
    pending = next.then(() => {}, () => {})
    return next
  }
}

export function createSqliteWasmAdapter(db: SQLiteDB): AsyncDatabase {
  const enqueue = createQueue()

  return {
    async execute(sql: string, params?: unknown[]): Promise<void> {
      await enqueue(() => db.run(sql, params as any[]))
    },

    async query<T>(sql: string, params?: unknown[]): Promise<T[]> {
      return enqueue(async () => {
        const rows = await db.run(sql, params as any[])
        return rows as T[]
      })
    },

    async queryFirst<T>(sql: string, params?: unknown[]): Promise<T | null> {
      return enqueue(async () => {
        const rows = await db.run(sql, params as any[])
        return (rows[0] as T) ?? null
      })
    },

    async transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T> {
      // Transaction runs its inner queries through the same queue
      // but we need to hold the queue for the entire transaction
      return enqueue(async () => {
        await db.run("BEGIN")
        try {
          // Create a non-queued adapter for use inside the transaction
          // since we already hold the queue
          const txDb: AsyncDatabase = {
            async execute(sql: string, params?: unknown[]): Promise<void> {
              await db.run(sql, params as any[])
            },
            async query<T2>(sql: string, params?: unknown[]): Promise<T2[]> {
              const rows = await db.run(sql, params as any[])
              return rows as T2[]
            },
            async queryFirst<T2>(sql: string, params?: unknown[]): Promise<T2 | null> {
              const rows = await db.run(sql, params as any[])
              return (rows[0] as T2) ?? null
            },
            async transaction<T2>(innerFn: (db: AsyncDatabase) => Promise<T2>): Promise<T2> {
              return innerFn(txDb)
            },
          }
          const result = await fn(txDb)
          await db.run("COMMIT")
          return result
        } catch (e) {
          await db.run("ROLLBACK")
          throw e
        }
      })
    },
  }
}
