import type { SyncStorage } from "@skwotty/core"

/**
 * SyncStorage implementation using localStorage for the web app.
 * Wraps synchronous localStorage in async API for compatibility with core's SyncStorage interface.
 */
export const localSyncStorage: SyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return localStorage.getItem(key)
  },
  async setItem(key: string, value: string): Promise<void> {
    localStorage.setItem(key, value)
  },
  async removeItem(key: string): Promise<void> {
    localStorage.removeItem(key)
  },
}
