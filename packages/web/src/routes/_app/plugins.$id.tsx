import { createFileRoute } from "@tanstack/react-router"
import { useState, useEffect } from "react"

const DEFAULT_REGISTRY_URL = "https://skwotty-sync.workers.dev"

interface PluginDetail {
  id: string
  name: string
  author: string
  description: string
  version: string
  download_url: string
  min_app_version: string
  icon_url: string | null
  homepage_url: string | null
  downloads: number
  created_at: string
  updated_at: string
}

export const Route = createFileRoute("/_app/plugins/$id")({
  component: PluginDetailPage,
})

function PluginDetailPage() {
  const { id } = Route.useParams()
  const [plugin, setPlugin] = useState<PluginDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchPlugin() {
      try {
        const res = await fetch(`${DEFAULT_REGISTRY_URL}/registry/plugins/${id}`)
        if (!res.ok) throw new Error("Plugin not found")
        const data = (await res.json()) as { plugin: PluginDetail }
        setPlugin(data.plugin)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load plugin")
      } finally {
        setLoading(false)
      }
    }
    fetchPlugin()
  }, [id])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (error || !plugin) {
    return (
      <div className="mx-auto max-w-lg p-6 text-center">
        <p className="text-destructive">{error || "Plugin not found"}</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl p-6 space-y-6">
      <div className="flex items-start gap-4">
        <div className="h-16 w-16 rounded-xl bg-secondary flex items-center justify-center text-2xl shrink-0">
          {plugin.icon_url ? (
            <img src={plugin.icon_url} alt="" className="h-16 w-16 rounded-xl object-cover" />
          ) : (
            "\uD83E\uDDE9"
          )}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{plugin.name}</h1>
          <p className="text-sm text-muted-foreground">
            by {plugin.author} &middot; v{plugin.version}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="text-sm">{plugin.description}</p>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="text-muted-foreground">Downloads</span>
            <p className="font-mono">{plugin.downloads.toLocaleString()}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Min App Version</span>
            <p className="font-mono">{plugin.min_app_version}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Published</span>
            <p>{new Date(plugin.created_at).toLocaleDateString()}</p>
          </div>
          <div>
            <span className="text-muted-foreground">Updated</span>
            <p>{new Date(plugin.updated_at).toLocaleDateString()}</p>
          </div>
        </div>

        {plugin.homepage_url && (
          <a
            href={plugin.homepage_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-primary hover:underline"
          >
            Homepage
          </a>
        )}
      </div>

      <button
        className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        onClick={() => {
          console.log("Install plugin:", plugin.download_url)
        }}
      >
        Install Plugin
      </button>
    </div>
  )
}
