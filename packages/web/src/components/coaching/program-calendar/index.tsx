import { useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CalendarPlus } from "lucide-react"
import type { ClientDetail, ProgramBlock } from "@/lib/api/types"
import { useProgramWorkouts, api } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { currentWeekNumber } from "@/lib/coaching/current-week-number"
import { useDensityMode } from "@/lib/coaching/use-density-mode"
import { useViewMode } from "@/lib/coaching/use-view-mode"
import { WeekView } from "./week-view"
import { MonthView } from "./month-view"
import { BlockView } from "./block-view"
import { DensityToggle } from "./density-toggle"
import { ViewModeToggle } from "./view-mode-toggle"
import { CalendarOptionsMenu } from "./calendar-options-menu"

export function ProgramCalendar({
  detail,
  selectedWorkoutId,
  onSelectWorkout,
}: {
  detail: ClientDetail
  selectedWorkoutId: string | null
  onSelectWorkout: (id: string | null) => void
}) {
  const program = detail.program

  if (!program) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-muted-foreground">
        No active program for this client.
      </div>
    )
  }

  return (
    <ProgramCalendarInner
      program={program}
      selectedWorkoutId={selectedWorkoutId}
      onSelectWorkout={onSelectWorkout}
    />
  )
}

function ProgramCalendarInner({
  program,
  selectedWorkoutId: _selectedWorkoutId,
  onSelectWorkout,
}: {
  program: NonNullable<ClientDetail["program"]>
  selectedWorkoutId: string | null
  onSelectWorkout: (id: string | null) => void
}) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const pw = useProgramWorkouts(program.id)
  const totalWeeks = Math.max(program.weeks, 1)
  const [density, setDensity] = useDensityMode()
  const [viewMode, setViewMode] = useViewMode()

  // Local working copy of blocks — seeded from server, updated optimistically
  // when the coach saves from the Manage panel so the view doesn't flicker
  // while ClientDetail re-fetches.
  const [blocks, setBlocks] = useState<ProgramBlock[]>(program.blocks ?? [])

  const saveBlocks = useMutation({
    mutationFn: (next: ProgramBlock[]) =>
      api.programs.updateProgramBlocks(program.id, next),
    onSuccess: (_data, next) => {
      setBlocks(next)
      // Program blocks live on the ClientDetail payload, which is keyed by
      // clientId not programId. Invalidate the whole coaching namespace so the
      // next visit re-fetches with the persisted state.
      queryClient.invalidateQueries({ queryKey: ["coaching"] })
      toast("Blocks saved", "success")
    },
    onError: (err) => toast(`Could not save blocks: ${err.message}`, "error"),
  })

  const defaultWeek = useMemo(
    () => currentWeekNumber(program.startDate ?? null, totalWeeks, new Date()),
    [program.startDate, totalWeeks],
  )
  const [weekNumber, setWeekNumber] = useState(defaultWeek)

  const today = new Date()
  const [monthYear, setMonthYear] = useState(today.getUTCFullYear())
  const [monthMonth, setMonthMonth] = useState(today.getUTCMonth() + 1)

  function handleAdd(targetWeek: number, dayOfWeek: number) {
    pw.create.mutate(
      {
        weekNumber: targetWeek,
        dayOfWeek,
        name: "Untitled workout",
        workoutType: "strength",
        notes: "",
      },
      {
        onSuccess: ({ programWorkout }) => {
          onSelectWorkout(programWorkout.id)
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

  // Inline toggles on md+ (labels appear at lg+); compact dropdown below md.
  const toolbar = (
    <>
      <div className="hidden md:flex md:items-center md:gap-2">
        <ViewModeToggle value={viewMode} onChange={setViewMode} />
        <DensityToggle value={density} onChange={setDensity} />
      </div>
      <div className="md:hidden">
        <CalendarOptionsMenu
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          density={density}
          onDensityChange={setDensity}
        />
      </div>
    </>
  )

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
      ) : viewMode === "month" ? (
        <MonthView
          year={monthYear}
          month={monthMonth}
          totalWeeks={totalWeeks}
          startDate={program.startDate ?? null}
          workouts={pw.data}
          onChangeMonth={(y, m) => {
            setMonthYear(y)
            setMonthMonth(m)
          }}
          onOpenWorkout={(w) => onSelectWorkout(w.id)}
          onAddWorkout={handleAdd}
          density={density}
          toolbarRight={toolbar}
        />
      ) : viewMode === "block" ? (
        <BlockView
          blocks={blocks}
          workouts={pw.data}
          onOpenWorkout={(w) => onSelectWorkout(w.id)}
          onSaveBlocks={(next) => saveBlocks.mutate(next)}
          isSaving={saveBlocks.isPending}
          toolbarRight={toolbar}
        />
      ) : (
        <WeekView
          weekNumber={weekNumber}
          totalWeeks={totalWeeks}
          weekSpan={viewMode === "two-week" ? 2 : 1}
          startDate={program.startDate ?? null}
          workouts={pw.data}
          onChangeWeek={setWeekNumber}
          onOpenWorkout={(w) => onSelectWorkout(w.id)}
          onAddWorkout={handleAdd}
          density={density}
          toolbarRight={toolbar}
        />
      )}
    </div>
  )
}
