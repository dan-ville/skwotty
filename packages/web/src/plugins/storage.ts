import type { PluginStorageAPI } from "@skwotty/plugin-sdk"

/**
 * Per-plugin localStorage-backed storage.
 * Keys are namespaced as `skwotty_plugin_{pluginId}_{key}`.
 */
export function createPluginStorage(pluginId: string): PluginStorageAPI {
  const prefix = `skwotty_plugin_${pluginId}_`

  return {
    async get<T = any>(key: string): Promise<T | null> {
      const raw = localStorage.getItem(prefix + key)
      if (raw === null) return null
      try {
        return JSON.parse(raw) as T
      } catch {
        return null
      }
    },

    async set<T = any>(key: string, value: T): Promise<void> {
      localStorage.setItem(prefix + key, JSON.stringify(value))
    },

    async delete(key: string): Promise<void> {
      localStorage.removeItem(prefix + key)
    },

    async getAll(): Promise<Record<string, any>> {
      const result: Record<string, any> = {}
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i)
        if (fullKey?.startsWith(prefix)) {
          const key = fullKey.slice(prefix.length)
          try {
            result[key] = JSON.parse(localStorage.getItem(fullKey)!)
          } catch {
            result[key] = localStorage.getItem(fullKey)
          }
        }
      }
      return result
    },
  }
}
