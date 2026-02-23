import type {
  PluginAPI,
  PluginDataAPI,
  SkwottyEvent,
  SkwottyEvents,
  Command,
  ViewRegistration,
  MetricRegistration,
  SettingsTabRegistration,
} from "@skwotty/plugin-sdk"
import type { LocalServices } from "@/lib/services"
import type { EventBus } from "./event-bus"
import { createPluginStorage } from "./storage"

export interface PluginRegistrations {
  views: ViewRegistration[]
  commands: Command[]
  metrics: MetricRegistration[]
  settingsTabs: SettingsTabRegistration[]
}

export interface PluginApiMap {
  [pluginId: string]: Record<string, (...args: any[]) => any>
}

/**
 * Creates a PluginAPI instance for a specific plugin.
 * Wraps the local services and event bus with per-plugin isolation.
 */
export function createPluginAPI(
  pluginId: string,
  services: LocalServices,
  eventBus: EventBus,
  registrations: PluginRegistrations,
  pluginApis: PluginApiMap,
): PluginAPI {
  const storage = createPluginStorage(pluginId)

  const data: PluginDataAPI = {
    workouts: {
      list: (filters) => services.workouts.list(filters?.status),
      getById: (id) => services.workouts.getById(id) as Promise<any>,
      create: (input) => services.workouts.create(input),
      update: (id, input) => services.workouts.update(id, input),
      delete: (id) => services.workouts.remove(id),
    },
    exercises: {
      list: (filters) => services.exercises.list(filters),
      getById: async (id) => {
        const all = await services.exercises.list()
        return all.find((e) => e.id === id) ?? null
      },
      create: (input) => services.exercises.create(input),
      update: async (_id, _input) => {
        throw new Error("Exercise update not yet supported")
      },
      delete: (id) => services.exercises.remove(id),
    },
    sets: {
      update: async (id, input) => {
        // Sets need workout/exercise context — plugins should use workouts API
        throw new Error("Use workouts.updateSet() instead. Direct set update requires workout context.")
      },
    },
  }

  return {
    data,
    storage,

    on<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>) {
      eventBus.on(pluginId, event, handler)
    },

    off<E extends SkwottyEvent>(event: E, handler: (data: SkwottyEvents[E]) => void | Promise<void>) {
      eventBus.off(pluginId, event, handler)
    },

    registerView(registration: ViewRegistration) {
      registrations.views.push({ ...registration, id: `${pluginId}:${registration.id}` })
    },

    registerMetric(registration: MetricRegistration) {
      registrations.metrics.push({ ...registration, id: `${pluginId}:${registration.id}` })
    },

    addCommand(command: Command) {
      registrations.commands.push({ ...command, id: `${pluginId}:${command.id}` })
    },

    addSettingsTab(tab: SettingsTabRegistration) {
      registrations.settingsTabs.push({ ...tab, id: `${pluginId}:${tab.id}` })
    },

    exposeApi(api: Record<string, (...args: any[]) => any>) {
      pluginApis[pluginId] = api
    },

    getPluginApi(targetPluginId: string) {
      return pluginApis[targetPluginId] ?? null
    },
  }
}
