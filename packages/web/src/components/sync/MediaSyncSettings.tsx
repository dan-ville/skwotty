import { useState, useEffect } from "react"

interface MediaSyncSettingsProps {
  onToggle?: (enabled: boolean) => void
}

export function MediaSyncSettings({ onToggle }: MediaSyncSettingsProps) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem("media_sync_enabled") === "true")
  const [hasSyncAccount, setHasSyncAccount] = useState(false)

  useEffect(() => {
    setHasSyncAccount(!!localStorage.getItem("sync_account"))
  }, [])

  function toggle() {
    const next = !enabled
    setEnabled(next)
    localStorage.setItem("media_sync_enabled", String(next))
    onToggle?.(next)
  }

  if (!hasSyncAccount) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 space-y-2">
        <h3 className="font-medium">Media Sync</h3>
        <p className="text-sm text-muted-foreground">
          Create a sync account to enable cross-device media sync.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-medium">Media Sync</h3>
          <p className="text-sm text-muted-foreground">
            Sync photos and videos across devices
          </p>
        </div>
        <button
          onClick={toggle}
          className={`relative h-6 w-11 rounded-full transition-colors ${
            enabled ? "bg-primary" : "bg-secondary"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
              enabled ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>

      {enabled && (
        <p className="text-xs text-muted-foreground">
          Thumbnails sync automatically. Full-size files download when you view them.
        </p>
      )}
    </div>
  )
}
