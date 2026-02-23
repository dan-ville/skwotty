export interface PluginStorageAPI {
  get<T = any>(key: string): Promise<T | null>
  set<T = any>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  getAll(): Promise<Record<string, any>>
}
