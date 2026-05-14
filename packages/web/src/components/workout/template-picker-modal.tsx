import { useState } from "react"
import { Search, X, FileText } from "lucide-react"
import { useTemplates, api, type WorkoutData } from "@/lib/api"

export function TemplatePickerModal({
  open,
  onSelect,
  onClose,
}: {
  open: boolean
  onSelect: (template: WorkoutData) => void
  onClose: () => void
}) {
  const { data: templates, isLoading } = useTemplates()
  const [search, setSearch] = useState("")
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const filtered = templates.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase().trim()),
  )

  async function handlePick(id: string) {
    setLoadingId(id)
    setError(null)
    try {
      const full = await api.templates.getById(id)
      onSelect(full)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load template")
      setLoadingId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 md:items-center">
      <div className="flex max-h-[80dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-card md:max-w-lg md:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-border p-4">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="flex-1 bg-transparent outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
            aria-label="Close template picker"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2" style={{ minHeight: "40dvh" }}>
          {error ? (
            <p className="m-2 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}

          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <FileText className="mb-3 h-10 w-10 text-muted-foreground/30" />
              <p className="font-medium text-muted-foreground">
                {templates.length === 0 ? "No templates yet" : "No templates match"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground/70">
                {templates.length === 0
                  ? "Create a template from the Templates page to reuse it here."
                  : "Try a different search term."}
              </p>
            </div>
          ) : (
            filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={loadingId !== null}
                onClick={() => handlePick(t.id)}
                className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-secondary disabled:opacity-50"
              >
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium">{t.name}</p>
                  {t.description ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {t.description}
                    </p>
                  ) : null}
                </div>
                {loadingId === t.id ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                ) : null}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
