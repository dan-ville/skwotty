import { useState } from "react"
import { Plus, CalendarPlus } from "lucide-react"
import type { ClientDetail, ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { AddProgramWorkoutModal } from "./add-program-workout-modal"
import { ProgramWorkoutRow } from "./program-workout-row"

export function ProgramWorkoutsView({ detail }: { detail: ClientDetail }) {
  const program = detail.program

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
        No active program for this client.
      </div>
    )
  }

  return <ProgramWorkoutsViewInner program={program} />
}

function ProgramWorkoutsViewInner({
  program,
}: {
  program: NonNullable<ClientDetail["program"]>
}) {
  const { toast } = useToast()
  const pw = useProgramWorkouts(program.id)
  const [addOpen, setAddOpen] = useState(false)
  const [defaultWeek, setDefaultWeek] = useState(1)

  const weeks = Math.max(program.weeks, 1)
  const byWeek = new Map<number, ProgramWorkoutListItem[]>()
  for (const w of pw.data) {
    const arr = byWeek.get(w.weekNumber) ?? []
    arr.push(w)
    byWeek.set(w.weekNumber, arr)
  }
  for (const arr of byWeek.values()) {
    arr.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.order - b.order)
  }

  function handleExpand() {
    pw.expand.mutate(1, {
      onSuccess: () => toast("Added next week", "success"),
      onError: (e) => toast(`Could not expand: ${e.message}`, "error"),
    })
  }

  function openAddForWeek(week: number) {
    setDefaultWeek(week)
    setAddOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{program.name}</h3>
          <p className="text-xs text-muted-foreground">
            {weeks} week{weeks === 1 ? "" : "s"} · {pw.data.length} workout{pw.data.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExpand}
            disabled={pw.expand.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <CalendarPlus className="h-4 w-4" /> + week
          </button>
          <button
            onClick={() => openAddForWeek(Math.max(weeks, 1))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Add workout
          </button>
        </div>
      </div>

      {pw.isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : pw.error ? (
        <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          Could not load workouts: {pw.error.message}
        </div>
      ) : (
        <div className="space-y-5">
          {Array.from({ length: weeks }, (_, i) => i + 1).map((weekNum) => {
            const items = byWeek.get(weekNum) ?? []
            return (
              <section key={weekNum}>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Week {weekNum}
                  </h4>
                  <button
                    onClick={() => openAddForWeek(weekNum)}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    + Add to week {weekNum}
                  </button>
                </div>
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-muted-foreground">
                    No workouts yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => (
                      <ProgramWorkoutRow key={item.id} workout={item} programId={program.id} />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AddProgramWorkoutModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        programId={program.id}
        defaultWeek={defaultWeek}
        maxWeek={weeks}
      />
    </div>
  )
}
