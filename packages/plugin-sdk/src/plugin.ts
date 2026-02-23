import type { PluginAPI } from "./api"
import type { PluginManifest } from "./manifest"

export abstract class SkwottyPlugin {
  app: PluginAPI
  manifest: PluginManifest

  constructor(app: PluginAPI, manifest: PluginManifest) {
    this.app = app
    this.manifest = manifest
  }

  abstract onLoad(): Promise<void>
  abstract onUnload(): Promise<void>
}
