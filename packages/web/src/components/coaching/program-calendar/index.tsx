import { useMemo, useState } from "react"
import { CalendarPlus } from "lucide-react"
import type { ClientDetail, ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { currentWeekNumber } from "@/lib/coaching/current-week-number"
import { WeekView } from "./week-view"
import { WorkoutBuilderDrawer } from "../workout-builder-drawer"

export function ProgramCalendar({ detail }: { detail: ClientDetail }) {
  const program = detail.program

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
        No active program for this client.
      </div>
    )
  }

  return <ProgramCalendarInner program={program} />
}

function ProgramCalendarInner({
  program,
}: {
  program: NonNullable<ClientDetail["program"]>
}) {
  const { toast } = useToast()
  const pw = useProgramWorkouts(program.id)
  const totalWeeks = Math.max(program.weeks, 1)

  const defaultWeek = useMemo(
    () => currentWeekNumber(program.startDate ?? null, totalWeeks, new Date()),
    [program.startDate, totalWeeks],
  )
  const [weekNumber, setWeekNumber] = useState(defaultWeek)
  const [openWorkoutId, setOpenWorkoutId] = useState<string | null>(null)

  const visibleWorkouts = pw.data.filter((w) => w.weekNumber === weekNumber)
  const openWorkout: ProgramWorkoutListItem | null =
    openWorkoutId ? pw.data.find((w) => w.id === openWorkoutId) ?? null : null

  function handleAdd(dayOfWeek: number) {
    pw.create.mutate(
      {
        weekNumber,
        dayOfWeek,
        name: "Untitled workout",
        workoutType: "strength",
        notes: "",
      },
      {
        onSuccess: ({ programWorkout }) => {
          // Server returns { programWorkout: { id, name, sourceBlueprintId, ... } }
          // (same shape consumed by the deleted AddProgramWorkoutModal).
          setOpenWorkoutId(programWorkout.id)
        },
        onError: (e) => toast(`Could not add workout: ${e.message}`, "error"),
      },
    )
  }

  function handleExpand() {
    pw.expand.mutate(1, {
      onSuccess: () => {
        toast("Added next week", "success")
        setWeekNumber(totalWeeks + 1)
      },
      onError: (e) => toast(`Could not expand: ${e.message}`, "error"),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-zinc-100">{program.name}</h3>
          <p className="text-xs text-muted-foreground">
            {totalWeeks} week{totalWeeks === 1 ? "" : "s"} · {pw.data.length} workout
            {pw.data.length === 1 ? "" : "s"}
          </p>
        </div>
        <button
          onClick={handleExpand}
          disabled={pw.expand.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <CalendarPlus className="h-4 w-4" /> + week
        </button>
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
        <WeekView
          weekNumber={weekNumber}
          totalWeeks={totalWeeks}
          startDate={program.startDate ?? null}
          workouts={visibleWorkouts}
          onChangeWeek={setWeekNumber}
          onOpenWorkout={(w) => setOpenWorkoutId(w.id)}
          onAddWorkout={handleAdd}
        />
      )}

      <WorkoutBuilderDrawer
        workout={openWorkout}
        programId={program.id}
        onClose={() => setOpenWorkoutId(null)}
      />
    </div>
  )
}
