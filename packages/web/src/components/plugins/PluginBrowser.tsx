import { useState, useEffect, useCallback } from "react"
import { PluginCard } from "./PluginCard"

const DEFAULT_REGISTRY_URL = "https://skwotty-sync.workers.dev"

interface RegistryPlugin {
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
}

type SortBy = "downloads" | "newest" | "name"

export function PluginBrowser() {
  const [plugins, setPlugins] = useState<RegistryPlugin[]>([])
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<SortBy>("downloads")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchPlugins = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ sort })
      if (search) params.set("search", search)

      const res = await fetch(`${DEFAULT_REGISTRY_URL}/registry/plugins?${params}`)
      if (!res.ok) throw new Error(`Failed to fetch: ${res.status}`)

      const data = (await res.json()) as { plugins: RegistryPlugin[] }
      setPlugins(data.plugins)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load plugins")
    } finally {
      setLoading(false)
    }
  }, [search, sort])

  useEffect(() => {
    fetchPlugins()
  }, [fetchPlugins])

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search plugins..."
          className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortBy)}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="downloads">Popular</option>
          <option value="newest">Newest</option>
          <option value="name">A-Z</option>
        </select>
      </div>

      {loading && (
        <div className="flex justify-center py-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-card p-4 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <button
            onClick={fetchPlugins}
            className="mt-2 text-xs text-primary hover:underline"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && plugins.length === 0 && (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">No plugins found</p>
        </div>
      )}

      <div className="grid gap-3">
        {plugins.map((plugin) => (
          <PluginCard
            key={plugin.id}
            plugin={{
              id: plugin.id,
              name: plugin.name,
              author: plugin.author,
              description: plugin.description,
              version: plugin.version,
              downloads: plugin.downloads,
              iconUrl: plugin.icon_url,
            }}
            onInstall={() => {
              // TODO: implement plugin installation from download_url
              console.log("Install plugin:", plugin.name, plugin.download_url)
            }}
          />
        ))}
      </div>
    </div>
  )
}
