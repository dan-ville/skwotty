import { useState, useEffect, useCallback } from "react"
import { usePluginManager } from "@/plugins/context"

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const { commands } = usePluginManager()

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault()
      setOpen((prev) => !prev)
    }
    if (e.key === "Escape") setOpen(false)
  }, [])

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  if (!open) return null

  const filtered = commands.filter((cmd) =>
    cmd.name.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
      <div className="fixed inset-0 bg-black/60" onClick={() => setOpen(false)} />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-border bg-card shadow-lg">
        <input
          autoFocus
          type="text"
          placeholder="Type a command..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-t-xl border-b border-border bg-transparent px-4 py-3 text-sm outline-none placeholder:text-muted-foreground"
        />
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-4 py-3 text-sm text-muted-foreground">
              No commands found.
            </div>
          ) : (
            filtered.map((cmd) => (
              <button
                key={cmd.id}
                onClick={() => {
                  setOpen(false)
                  cmd.callback()
                }}
                className="flex w-full items-center gap-2 rounded-lg px-4 py-2 text-sm hover:bg-secondary"
              >
                {cmd.name}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
