import { useEffect, useRef } from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarRange, ChevronLeft, ChevronRight, Loader2, Play, StickyNote, X } from "lucide-react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useMyCoach } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { formatSetsForDisplay } from "@/lib/coaching/format-sets"
import { WorkoutTypeBadge } from "../shared/workout-type-badge"

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function WorkoutDetailDrawer({
  workout,
  collapsed,
  onToggleCollapse,
  onDeselect,
}: {
  workout: ProgramWorkoutListItem | null
  collapsed: boolean
  onToggleCollapse: () => void
  onDeselect: () => void
}) {
  const { startWorkout } = useMyCoach()
  const { toast } = useToast()
  const navigate = useNavigate()

  const onDeselectRef = useRef(onDeselect)
  onDeselectRef.current = onDeselect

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
        aria-label="Workout detail sidebar (collapsed)"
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

  const exercises = workout?.exercises ?? []
  const canStart = !!workout && exercises.length > 0

  function handleStart() {
    if (!workout) return
    startWorkout.mutate(workout.id, {
      onSuccess: ({ workout: started }) => {
        navigate({ to: "/workout/$id/live", params: { id: started.id } })
      },
      onError: (e) => toast(`Could not start: ${e.message}`, "error"),
    })
  }

  return (
    <aside
      role="region"
      aria-label={workout ? `${workout.name} details` : "Workout detail sidebar"}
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
              Workout detail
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
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {workout.notes ? (
              <div className="rounded-lg border border-amber-700/40 bg-amber-950/30 p-3">
                <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-amber-300/80">
                  <StickyNote className="h-3 w-3" /> Note from coach
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-amber-100">{workout.notes}</p>
              </div>
            ) : null}

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Plan
              </h3>
              {exercises.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-6 text-center text-sm text-muted-foreground">
                  Your coach hasn't filled in exercises for this workout yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {exercises.map((ex, i) => {
                    const summary = formatSetsForDisplay(ex.sets ?? [])
                    const setCount = ex.sets?.length ?? 0
                    return (
                      <li
                        key={ex.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">#{i + 1}</p>
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {ex.exercise?.name ?? "Unnamed exercise"}
                          </p>
                          {ex.exercise?.primaryMuscles ? (
                            <p className="text-[11px] text-zinc-500">{ex.exercise.primaryMuscles}</p>
                          ) : null}
                        </div>
                        <span className="shrink-0 font-mono text-xs text-zinc-400">
                          {summary || `${setCount} set${setCount === 1 ? "" : "s"}`}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="border-t border-zinc-800 p-4">
            <button
              onClick={handleStart}
              disabled={!canStart || startWorkout.isPending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {startWorkout.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Start workout
            </button>
            {!canStart ? (
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                Can't start yet — no exercises in this workout.
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <div>
            <CalendarRange className="mx-auto mb-3 h-10 w-10 text-zinc-700" />
            <p className="text-sm font-medium text-zinc-300">Select a workout</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click a workout in the calendar to see exercises and start it.
            </p>
          </div>
        </div>
      )}
    </aside>
  )
}
