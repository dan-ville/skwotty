import { useEffect, useRef, useState } from "react"
import { CalendarRange, ChevronRight, ChevronLeft, X } from "lucide-react"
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
  collapsed,
  onToggleCollapse,
  onDeselect,
}: {
  workout: ProgramWorkoutListItem | null
  programId: string
  collapsed: boolean
  onToggleCollapse: () => void
  onDeselect: () => void
}) {
  const [tab, setTab] = useState<Tab>("build")

  const onDeselectRef = useRef(onDeselect)
  onDeselectRef.current = onDeselect

  useEffect(() => {
    if (!workout) return
    setTab("build")
  }, [workout?.id])

  useEffect(() => {
    if (!workout) return
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDeselectRef.current()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [workout?.id])

  if (collapsed) {
    return (
      <aside
        aria-label="Workout builder sidebar (collapsed)"
        className="flex h-full w-full flex-col items-center border-l border-zinc-800 bg-zinc-950 py-3"
      >
        <button
          onClick={onToggleCollapse}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-900"
          aria-label="Expand sidebar"
          title="Expand sidebar"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {workout ? (
          <p
            className="flex-1 mt-3 px-1 text-[11px] text-zinc-400 [writing-mode:vertical-rl] rotate-180 truncate text-center"
            title={workout.name}
          >
            {workout.name}
          </p>
        ) : (
          <p className="flex-1 mt-3 px-1 text-[10px] uppercase tracking-wide text-zinc-600 [writing-mode:vertical-rl] rotate-180">
            Workout
          </p>
        )}
      </aside>
    )
  }

  return (
    <aside
      role="region"
      aria-label={workout ? `Edit ${workout.name}` : "Workout builder sidebar"}
      className="flex h-full w-full flex-col border-l border-zinc-800 bg-zinc-950"
    >
      <header className="flex items-start justify-between gap-2 border-b border-zinc-800 p-4">
        {workout ? (
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {WEEKDAY[workout.dayOfWeek]} · Week {workout.weekNumber}
            </p>
            <h2 className="mt-1 truncate text-lg font-semibold text-zinc-100">{workout.name}</h2>
            <div className="mt-1.5">
              <WorkoutTypeBadge type={workout.workoutType} />
            </div>
          </div>
        ) : (
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Workout builder
            </p>
            <h2 className="mt-1 text-lg font-semibold text-zinc-100">No workout selected</h2>
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {workout ? (
            <button
              onClick={onDeselect}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-900"
              aria-label="Deselect workout"
              title="Deselect workout"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <button
            onClick={onToggleCollapse}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-900"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {workout ? (
        <>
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
            {tab === "build" ? <BuildTab workout={workout} programId={programId} onClose={onDeselect} /> : null}
            {tab === "notes" ? <NotesTab workout={workout} programId={programId} /> : null}
            {tab === "history" ? <HistoryTab workout={workout} /> : null}
          </div>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div>
            <CalendarRange className="mx-auto mb-3 h-10 w-10 text-zinc-700" />
            <p className="text-sm font-medium text-zinc-300">Select a workout</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click a workout in the calendar to edit it here. Click an empty day to add one.
            </p>
          </div>
        </div>
      )}
    </aside>
  )
}
