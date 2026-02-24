import type { PluginManifest, Command, ViewRegistration, MetricRegistration, SettingsTabRegistration } from "@skwotty/plugin-sdk"
import { SkwottyPlugin } from "@skwotty/plugin-sdk"
import type { LocalServices } from "@/lib/services"
import { EventBus } from "./event-bus"
import { createPluginAPI, type PluginRegistrations, type PluginApiMap } from "./api-impl"

interface LoadedPlugin {
  manifest: PluginManifest
  instance: SkwottyPlugin
  enabled: boolean
}

const APP_VERSION = "0.1.0"

function satisfiesVersion(required: string, current: string): boolean {
  const [rMajor, rMinor] = required.split(".").map(Number)
  const [cMajor, cMinor] = current.split(".").map(Number)
  if (cMajor > rMajor) return true
  if (cMajor === rMajor && cMinor >= rMinor) return true
  return false
}

export class PluginManager {
  private plugins = new Map<string, LoadedPlugin>()
  private eventBus = new EventBus()
  private registrations: PluginRegistrations = {
    views: [],
    commands: [],
    metrics: [],
    settingsTabs: [],
  }
  private pluginApis: PluginApiMap = {}
  private services: LocalServices

  constructor(services: LocalServices) {
    this.services = services
  }

  async loadPlugin(manifest: PluginManifest, moduleUrl: string): Promise<void> {
    if (this.plugins.has(manifest.id)) {
      throw new Error(`Plugin ${manifest.id} is already loaded`)
    }

    if (!satisfiesVersion(manifest.minAppVersion, APP_VERSION)) {
      throw new Error(
        `Plugin ${manifest.id} requires app version ${manifest.minAppVersion}, current is ${APP_VERSION}`,
      )
    }

    const pluginApi = createPluginAPI(
      manifest.id,
      this.services,
      this.eventBus,
      this.registrations,
      this.pluginApis,
    )

    try {
      const mod = await import(/* @vite-ignore */ moduleUrl)
      const PluginClass = mod.default ?? mod[Object.keys(mod)[0]]

      if (!PluginClass || !(PluginClass.prototype instanceof SkwottyPlugin)) {
        throw new Error(`Module does not export a SkwottyPlugin subclass`)
      }

      const instance = new PluginClass(pluginApi, manifest)
      await instance.onLoad()

      this.plugins.set(manifest.id, { manifest, instance, enabled: true })
      console.log(`Plugin loaded: ${manifest.name} v${manifest.version}`)
    } catch (err) {
      // Clean up any partial registrations
      this.removeRegistrationsForPlugin(manifest.id)
      this.eventBus.removeAllForPlugin(manifest.id)
      throw err
    }
  }

  async unloadPlugin(pluginId: string): Promise<void> {
    const loaded = this.plugins.get(pluginId)
    if (!loaded) return

    try {
      await loaded.instance.onUnload()
    } catch (err) {
      console.error(`Plugin ${pluginId} failed during onUnload:`, err)
    }

    this.eventBus.removeAllForPlugin(pluginId)
    this.removeRegistrationsForPlugin(pluginId)
    delete this.pluginApis[pluginId]
    this.plugins.delete(pluginId)
    console.log(`Plugin unloaded: ${pluginId}`)
  }

  async enablePlugin(pluginId: string): Promise<void> {
    const loaded = this.plugins.get(pluginId)
    if (!loaded || loaded.enabled) return
    loaded.enabled = true
    await loaded.instance.onLoad()
  }

  async disablePlugin(pluginId: string): Promise<void> {
    const loaded = this.plugins.get(pluginId)
    if (!loaded || !loaded.enabled) return
    loaded.enabled = false
    await loaded.instance.onUnload()
    this.eventBus.removeAllForPlugin(pluginId)
    this.removeRegistrationsForPlugin(pluginId)
  }

  getLoadedPlugins(): PluginManifest[] {
    return Array.from(this.plugins.values()).map((p) => p.manifest)
  }

  listPlugins(): { id: string; manifest: PluginManifest; enabled: boolean }[] {
    return Array.from(this.plugins.entries()).map(([id, p]) => ({
      id,
      manifest: p.manifest,
      enabled: p.enabled,
    }))
  }

  getRegisteredViews(): ViewRegistration[] {
    return [...this.registrations.views]
  }

  getRegisteredCommands(): Command[] {
    return [...this.registrations.commands]
  }

  getRegisteredMetrics(): MetricRegistration[] {
    return [...this.registrations.metrics]
  }

  getRegisteredSettingsTabs(): SettingsTabRegistration[] {
    return [...this.registrations.settingsTabs]
  }

  getEventBus(): EventBus {
    return this.eventBus
  }

  private removeRegistrationsForPlugin(pluginId: string): void {
    const prefix = `${pluginId}:`
    this.registrations.views = this.registrations.views.filter((v) => !v.id.startsWith(prefix))
    this.registrations.commands = this.registrations.commands.filter((c) => !c.id.startsWith(prefix))
    this.registrations.metrics = this.registrations.metrics.filter((m) => !m.id.startsWith(prefix))
    this.registrations.settingsTabs = this.registrations.settingsTabs.filter((t) => !t.id.startsWith(prefix))
  }
}
