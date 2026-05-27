import { X } from "lucide-react"

export function SelectionModeBanner({
  count,
  mode,
  onCancel,
}: {
  count: number
  mode: "create" | "edit"
  onCancel: () => void
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center justify-between gap-3 border-b border-primary/30 bg-primary/10 px-4 py-2 backdrop-blur-sm md:-mx-6 md:px-6">
      <div className="text-sm font-medium text-primary">
        {mode === "create" ? "Building superset" : "Editing superset"}
        <span className="ml-2 text-primary/70">· {count} selected</span>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10"
        aria-label="Cancel selection"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
