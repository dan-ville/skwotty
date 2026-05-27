import { cn } from "@/lib/utils"

type Props = {
  count: number
  mode: "create" | "edit"
  isMobile: boolean
  onCancel: () => void
  onCommit: () => void
}

export function SelectionModeActionBar({ count, mode, isMobile, onCancel, onCommit }: Props) {
  const canCommit = count >= 2
  const showUngroup = mode === "edit" && count <= 1
  const cta = showUngroup
    ? "Ungroup"
    : mode === "edit"
      ? "Save changes"
      : "Group as superset"

  const buttons = (
    <>
      <button
        type="button"
        onClick={onCancel}
        className="flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-secondary font-medium text-foreground transition-colors hover:bg-secondary/80"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onCommit}
        disabled={!canCommit && !showUngroup}
        className={cn(
          "flex h-11 flex-1 items-center justify-center rounded-xl font-semibold transition-colors",
          showUngroup
            ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
          !canCommit && !showUngroup && "opacity-50",
        )}
      >
        {cta}
      </button>
    </>
  )

  // Mobile: full-width bar pinned to the bottom. z-[60] sits above the mobile
  // bottom nav (z-50) so this replaces it while selecting.
  if (isMobile) {
    return (
      <div className="fixed inset-x-0 bottom-0 z-[60] flex gap-3 border-t border-border bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        {buttons}
      </div>
    )
  }

  // Desktop: a floating bar fixed to the viewport bottom. Offset by the sidebar
  // width and centered to the content column (max-w-3xl) so it tracks the page.
  // The outer layer ignores pointer events so the empty gutters stay clickable.
  return (
    <div className="pointer-events-none fixed bottom-4 right-0 left-[var(--sidebar-width,0px)] z-[60] px-4 md:px-6">
      <div className="pointer-events-auto mx-auto flex max-w-3xl gap-3 rounded-xl border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur">
        {buttons}
      </div>
    </div>
  )
}
