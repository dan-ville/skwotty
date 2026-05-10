import { useState, useEffect } from "react"
import { usePluginManager } from "@/plugins/context"
import { PluginCard } from "./PluginCard"

export function PluginSettings() {
  const { manager } = usePluginManager()
  const [plugins, setPlugins] = useState<Array<{
    id: string
    name: string
    version: string
    description: string
    enabled: boolean
  }>>([])

  useEffect(() => {
    if (!manager) return
    const list = manager.listPlugins()
    setPlugins(
      list.map((p) => ({
        id: p.id,
        name: p.manifest.name,
        version: p.manifest.version,
        description: p.manifest.description,
        enabled: p.enabled,
      })),
    )
  }, [manager])

  if (!manager) return null

  if (plugins.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center space-y-2">
        <p className="text-muted-foreground">No plugins installed</p>
        <p className="text-xs text-muted-foreground">
          Browse the plugin registry to discover and install plugins.
        </p>
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      {plugins.map((plugin) => (
        <PluginCard
          key={plugin.id}
          plugin={{
            id: plugin.id,
            name: plugin.name,
            author: "",
            description: plugin.description,
            version: plugin.version,
            downloads: 0,
            installed: true,
            enabled: plugin.enabled,
          }}
          onToggle={() => {
            if (plugin.enabled) {
              manager.disablePlugin(plugin.id)
            } else {
              manager.enablePlugin(plugin.id)
            }
            setPlugins((prev) =>
              prev.map((p) =>
                p.id === plugin.id ? { ...p, enabled: !p.enabled } : p,
              ),
            )
          }}
          onUninstall={() => {
            if (confirm(`Uninstall ${plugin.name}?`)) {
              manager.unloadPlugin(plugin.id)
              setPlugins((prev) => prev.filter((p) => p.id !== plugin.id))
            }
          }}
        />
      ))}
    </div>
  )
}
