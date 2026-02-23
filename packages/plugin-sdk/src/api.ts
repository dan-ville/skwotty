import type { SkwottyEvent, SkwottyEvents } from "./events"
import type { Command, ViewRegistration, MetricRegistration, SettingsTabRegistration } from "./extensions"
import type { PluginStorageAPI } from "./storage"

export interface PluginDataAPI {
  workouts: {
    list(filters?: any): Promise<any[]>
    getById(id: string): Promise<any>
    create(input: any): Promise<any>
    update(id: string, input: any): Promise<any>
    delete(id: string): Promise<void>
  }
  exercises: {
    list(filters?: any): Promise<any[]>
    getById(id: string): Promise<any>
    create(input: any): Promise<any>
    update(id: string, input: any): Promise<any>
    delete(id: string): Promise<void>
  }
  sets: {
    update(id: string, input: any): Promise<any>
  }
}

export interface PluginAPI {
  data: PluginDataAPI
  storage: PluginStorageAPI

  // Events
  on<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>): void
  off<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>): void

  // Extension points
  registerView(registration: ViewRegistration): void
  registerMetric(registration: MetricRegistration): void
  addCommand(command: Command): void
  addSettingsTab(tab: SettingsTabRegistration): void

  // Inter-plugin communication
  exposeApi(api: Record<string, (...args: any[]) => any>): void
  getPluginApi(pluginId: string): Record<string, (...args: any[]) => any> | null
}
