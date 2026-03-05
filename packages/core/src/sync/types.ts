export type SyncState = "idle" | "syncing" | "error" | "offline"

export interface SyncAccount {
  serverUrl: string
  sessionId: string
  userId: string
  deviceId: string
  email?: string
  name?: string
}

export interface Changeset {
  table: string
  rowId: string
  operation: "INSERT" | "UPDATE" | "DELETE"
  data: Record<string, unknown> | null
  timestamp: string
}

export interface SyncStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}
