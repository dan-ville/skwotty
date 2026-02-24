import { useState, useEffect, useCallback } from "react"
import type { SyncState } from "@/lib/sync"

interface SyncStatusProps {
  syncState: SyncState
  onSyncNow?: () => void
}

export function SyncStatus({ syncState, onSyncNow }: SyncStatusProps) {
  const [showTooltip, setShowTooltip] = useState(false)

  const icon = syncStateIcon(syncState)
  const label = syncStateLabel(syncState)

  return (
    <div className="relative">
      <button
        onClick={onSyncNow}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-muted-foreground hover:bg-secondary transition-colors"
        title={label}
      >
        <span className={syncState === "syncing" ? "animate-spin" : ""}>{icon}</span>
        <span className="hidden sm:inline">{label}</span>
      </button>
      {showTooltip && (
        <div className="absolute top-full right-0 mt-1 rounded-md bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-md border border-border whitespace-nowrap z-50">
          {label}
        </div>
      )}
    </div>
  )
}

function syncStateIcon(state: SyncState): string {
  switch (state) {
    case "idle": return "\u2601\uFE0F"     // cloud
    case "syncing": return "\u21BB"         // rotating arrows
    case "error": return "\u26A0\uFE0F"     // warning
    case "offline": return "\u2601\uFE0F"   // cloud (dimmed via class)
  }
}

function syncStateLabel(state: SyncState): string {
  switch (state) {
    case "idle": return "Synced"
    case "syncing": return "Syncing..."
    case "error": return "Sync error"
    case "offline": return "Offline"
  }
}

/**
 * Hook to manage sync state for components.
 */
export function useSyncState() {
  const [state, setState] = useState<SyncState>("idle")
  const [isEnabled, setIsEnabled] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem("sync_account")
    setIsEnabled(!!stored)
  }, [])

  const updateState = useCallback((newState: SyncState) => {
    setState(newState)
  }, [])

  return { state, isEnabled, updateState }
}
