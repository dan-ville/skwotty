import type { SyncStorage } from "@skwotty/core"

/**
 * SyncStorage implementation using localStorage for the web app.
 * Provides both the sync (`getItem`/`setItem`/`removeItem`) and async
 * (`get`/`set`) facets that the core SyncStorage interface requires.
 */
export const localSyncStorage: SyncStorage = {
  getItem(key: string): string | null {
    return localStorage.getItem(key)
  },
  setItem(key: string, value: string): void {
    localStorage.setItem(key, value)
  },
  removeItem(key: string): void {
    localStorage.removeItem(key)
  },
  async get(key: string): Promise<string | null> {
    return localStorage.getItem(key)
  },
  async set(key: string, value: string): Promise<void> {
    localStorage.setItem(key, value)
  },
}
