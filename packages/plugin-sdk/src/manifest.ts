export interface PluginManifest {
  id: string
  name: string
  version: string
  minAppVersion: string
  author: string
  description: string
  main: string
  permissions?: string[]
}
