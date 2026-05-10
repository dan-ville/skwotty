/**
 * Compatibility stubs for web app imports that reference removed modules.
 * These will be removed when the web app is rewired to use the API (sub-project 2).
 */

// ── Database interfaces (stubs) ──

export interface AsyncDatabase {
  execute(sql: string, params?: unknown[]): Promise<void>
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  queryFirst<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>
  transaction<T>(fn: (db: AsyncDatabase) => Promise<T>): Promise<T>
}

export interface SqliteDatabase {
  exec(sql: string): void
  run(sql: string, params?: unknown[]): void
  get<T = unknown>(sql: string, params?: unknown[]): T | undefined
  all<T = unknown>(sql: string, params?: unknown[]): T[]
}

export function initLocalDatabase(_db: SqliteDatabase, _options?: unknown): void {
  // no-op stub
}

export const SCHEMA_V1 = ""

export function initAsyncLocalDatabase(_db: AsyncDatabase, _options?: unknown): Promise<void> {
  return Promise.resolve()
}

// ── Service factory stubs ──

export function createWorkoutService(_db: AsyncDatabase): any {
  throw new Error("createWorkoutService removed — use the API instead")
}

export function createExerciseService(_db: AsyncDatabase): any {
  throw new Error("createExerciseService removed — use the API instead")
}

export function createTemplateService(_db: AsyncDatabase): any {
  throw new Error("createTemplateService removed — use the API instead")
}

export function createUserService(_db: AsyncDatabase, _deps?: unknown): any {
  throw new Error("createUserService removed — use the API instead")
}

export function createAnalyticsService(_db: AsyncDatabase): any {
  throw new Error("createAnalyticsService removed — use the API instead")
}

export function createCoachingService(_db: AsyncDatabase): any {
  throw new Error("createCoachingService removed — use the API instead")
}

export function createProgramService(_db: AsyncDatabase): any {
  throw new Error("createProgramService removed — use the API instead")
}

// ── Sync stubs ──

export type SyncState = "idle" | "syncing" | "error" | "offline"

export interface SyncAccount {
  serverUrl: string
  sessionId: string
  userId: string
  email: string
  name?: string
  deviceId: string
}

export interface SyncStorage {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SyncProgress {
  phase: string
  current: number
  total: number
  totalSoFar: number
}

export interface SyncClientOptions {
  serverUrl?: string
  sessionId?: string
  userId?: string
  localUserId: string
  deviceId?: string
  account?: SyncAccount
  db: AsyncDatabase
  storage: SyncStorage
  intervalMs?: number
  onStateChange?: (state: SyncState) => void
  onProgress?: (progress: SyncProgress) => void
  onError?: (err: Error) => void
}

export interface Changeset {
  id: string
  table: string
  rowId: string
  operation: string
  data: Record<string, unknown> | null
  timestamp: string
}

export class SyncClient {
  constructor(_options: SyncClientOptions) {}
  async init() {}
  start() {}
  stop() {}
  async sync() {}
  async syncNow() {}
  getState(): SyncState { return "idle" }
}

export function recordSyncChange(
  _db: AsyncDatabase,
  _table: string,
  _rowId: string,
  _operation: string,
  _data?: Record<string, unknown>,
) {
  // no-op stub
}

export function applyRemoteChangeset(
  _db: AsyncDatabase,
  _changesets: unknown[],
) {
  // no-op stub
}
