import { useEffect, useRef, useState } from "react"
import { X } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { WorkoutTypeBadge } from "../shared/workout-type-badge"
import { BuildTab } from "./build-tab"
import { NotesTab } from "./notes-tab"
import { HistoryTab } from "./history-tab"

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

type Tab = "build" | "notes" | "history"

export function WorkoutBuilderDrawer({
  workout,
  programId,
  onClose,
}: {
  workout: ProgramWorkoutListItem | null
  programId: string
  onClose: () => void
}) {
  const [tab, setTab] = useState<Tab>("build")

  // Stable ref so the Esc handler doesn't churn on every parent render
  // (onClose is typically a fresh arrow function from the parent).
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!workout) return
    setTab("build")
  }, [workout?.id])

  useEffect(() => {
    if (!workout) return
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseRef.current()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [workout?.id])

  if (!workout) return null

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-label={`Edit ${workout.name}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {WEEKDAY[workout.dayOfWeek]} · Week {workout.weekNumber}
            </p>
            <h2 className="mt-1 truncate text-lg font-semibold text-zinc-100">{workout.name}</h2>
            <div className="mt-1.5">
              <WorkoutTypeBadge type={workout.workoutType} />
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <nav className="flex border-b border-zinc-800" role="tablist">
          {(["build", "notes", "history"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`flex-1 px-3 py-2.5 text-sm font-medium transition ${
                tab === t
                  ? "border-b-2 border-primary text-zinc-100"
                  : "border-b-2 border-transparent text-muted-foreground hover:text-zinc-200"
              }`}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto">
          {tab === "build" ? <BuildTab workout={workout} programId={programId} onClose={onClose} /> : null}
          {tab === "notes" ? <NotesTab workout={workout} programId={programId} /> : null}
          {tab === "history" ? <HistoryTab workout={workout} /> : null}
        </div>
      </aside>
    </>
  )
}
