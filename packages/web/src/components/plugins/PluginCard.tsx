interface PluginInfo {
  id: string
  name: string
  author: string
  description: string
  version: string
  downloads: number
  iconUrl?: string | null
  installed?: boolean
  enabled?: boolean
}

interface PluginCardProps {
  plugin: PluginInfo
  onInstall?: () => void
  onUninstall?: () => void
  onToggle?: () => void
  onViewDetails?: () => void
}

export function PluginCard({ plugin, onInstall, onUninstall, onToggle, onViewDetails }: PluginCardProps) {
  return (
    <div
      className="rounded-xl border border-border bg-card p-4 space-y-3 hover:border-primary/30 transition-colors cursor-pointer"
      onClick={onViewDetails}
    >
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-lg bg-secondary flex items-center justify-center text-lg shrink-0">
          {plugin.iconUrl ? (
            <img src={plugin.iconUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
          ) : (
            "\uD83E\uDDE9"
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium truncate">{plugin.name}</h3>
          <p className="text-xs text-muted-foreground">by {plugin.author} &middot; v{plugin.version}</p>
        </div>
      </div>

      <p className="text-sm text-muted-foreground line-clamp-2">{plugin.description}</p>

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground font-mono">
          {formatDownloads(plugin.downloads)} downloads
        </span>

        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
          {plugin.installed ? (
            <>
              <button
                onClick={onToggle}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  plugin.enabled
                    ? "bg-primary/10 text-primary hover:bg-primary/20"
                    : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                }`}
              >
                {plugin.enabled ? "Enabled" : "Disabled"}
              </button>
              <button
                onClick={onUninstall}
                className="rounded-lg px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10 transition-colors"
              >
                Uninstall
              </button>
            </>
          ) : (
            <button
              onClick={onInstall}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Install
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function formatDownloads(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
  return String(n)
}
