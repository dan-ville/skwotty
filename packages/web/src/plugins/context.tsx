import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import { PluginManager } from "./manager"
import type { LocalServices } from "@/lib/services"
import type { Command, ViewRegistration, MetricRegistration, SettingsTabRegistration } from "@skwotty/plugin-sdk"

interface PluginManagerContextValue {
  manager: PluginManager | null
  views: ViewRegistration[]
  commands: Command[]
  metrics: MetricRegistration[]
  settingsTabs: SettingsTabRegistration[]
  refresh: () => void
}

const PluginManagerContext = createContext<PluginManagerContextValue>({
  manager: null,
  views: [],
  commands: [],
  metrics: [],
  settingsTabs: [],
  refresh: () => {},
})

export function PluginManagerProvider({
  services,
  children,
}: {
  services: LocalServices
  children: ReactNode
}) {
  const [manager] = useState(() => new PluginManager(services))
  const [views, setViews] = useState<ViewRegistration[]>([])
  const [commands, setCommands] = useState<Command[]>([])
  const [metrics, setMetrics] = useState<MetricRegistration[]>([])
  const [settingsTabs, setSettingsTabs] = useState<SettingsTabRegistration[]>([])

  const refresh = () => {
    setViews(manager.getRegisteredViews())
    setCommands(manager.getRegisteredCommands())
    setMetrics(manager.getRegisteredMetrics())
    setSettingsTabs(manager.getRegisteredSettingsTabs())
  }

  useEffect(() => {
    refresh()
  }, [])

  return (
    <PluginManagerContext.Provider
      value={{ manager, views, commands, metrics, settingsTabs, refresh }}
    >
      {children}
    </PluginManagerContext.Provider>
  )
}

export function usePluginManager() {
  return useContext(PluginManagerContext)
}
