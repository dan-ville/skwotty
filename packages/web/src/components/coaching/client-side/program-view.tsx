import { useMemo, useState } from "react"
import { Link } from "@tanstack/react-router"
import { Calendar, Users } from "lucide-react"
import { useMyCoach, useProgramWorkouts } from "@/lib/api"
import { currentWeekNumber } from "@/lib/coaching/current-week-number"
import { useDensityMode } from "@/lib/coaching/use-density-mode"
import { useViewMode } from "@/lib/coaching/use-view-mode"
import { Drawer, DrawerContent } from "@/components/ui/drawer"
import { WeekView } from "../program-calendar/week-view"
import { MonthView } from "../program-calendar/month-view"
import { BlockView } from "../program-calendar/block-view"
import { DensityToggle } from "../program-calendar/density-toggle"
import { ViewModeToggle } from "../program-calendar/view-mode-toggle"
import { CalendarOptionsMenu } from "../program-calendar/calendar-options-menu"
import { WorkoutDetailDrawer } from "./workout-detail-drawer"

export function ProgramView() {
  const myCoach = useMyCoach()

  if (myCoach.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const program = myCoach.data?.program ?? null

  if (!myCoach.data || !program) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
        <h1 className="text-xl font-semibold">No active program</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You'll see your program here once your coach sets one up.
        </p>
        <Link
          to="/coaching/my-coach"
          className="mt-4 inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Go to my coach
        </Link>
      </div>
    )
  }

  return <ProgramViewInner program={program} />
}

function ProgramViewInner({
  program,
}: {
  program: NonNullable<NonNullable<ReturnType<typeof useMyCoach>["data"]>["program"]>
}) {
  const pw = useProgramWorkouts(program.id)
  const totalWeeks = Math.max(program.weeks, 1)

  const defaultWeek = useMemo(
    () => currentWeekNumber(program.startDate ?? null, totalWeeks, new Date()),
    [program.startDate, totalWeeks],
  )
  const [weekNumber, setWeekNumber] = useState(defaultWeek)
  const [openWorkoutId, setOpenWorkoutId] = useState<string | null>(null)
  const [drawerCollapsed, setDrawerCollapsed] = useState(false)
  const [density, setDensity] = useDensityMode()
  const [viewMode, setViewMode] = useViewMode()

  const today = new Date()
  const [monthYear, setMonthYear] = useState(today.getUTCFullYear())
  const [monthMonth, setMonthMonth] = useState(today.getUTCMonth() + 1)

  const openWorkout = openWorkoutId ? pw.data.find((w) => w.id === openWorkoutId) ?? null : null
  const drawerOpen = !!openWorkout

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

  function handleOpenWorkout(w: { id: string }) {
    setOpenWorkoutId(w.id)
    setDrawerCollapsed(false)
  }

  // Persistent sidebar is lg+ only; below lg the workout opens as a bottom Drawer.
  const desktopSidebarWidth = drawerCollapsed
    ? "lg:pr-[4.5rem]"
    : "lg:pr-[29.5rem] xl:pr-[33.5rem]"

  return (
    <>
      <div className={`space-y-5 p-4 md:p-6 ${desktopSidebarWidth}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-zinc-100">
              <Calendar className="h-5 w-5 text-primary" />
              {program.name}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {totalWeeks} week{totalWeeks === 1 ? "" : "s"} · {pw.data.length} workout
              {pw.data.length === 1 ? "" : "s"}
            </p>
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
            onOpenWorkout={handleOpenWorkout}
            readOnly
            density={density}
            toolbarRight={toolbar}
          />
        ) : viewMode === "block" ? (
          <BlockView
            blocks={program.blocks ?? []}
            workouts={pw.data}
            onOpenWorkout={handleOpenWorkout}
            onSaveBlocks={() => { /* read-only for clients */ }}
            readOnly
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
            onOpenWorkout={handleOpenWorkout}
            readOnly
            density={density}
            toolbarRight={toolbar}
          />
        )}
      </div>

      {/* lg+: persistent right sidebar pinned to viewport edge */}
      <aside
        className={`fixed top-0 right-0 z-30 hidden h-svh lg:flex ${
          drawerCollapsed ? "w-12" : "w-[28rem] xl:w-[32rem]"
        }`}
      >
        <WorkoutDetailDrawer
          workout={openWorkout}
          collapsed={drawerCollapsed}
          onToggleCollapse={() => setDrawerCollapsed((v) => !v)}
          onDeselect={() => setOpenWorkoutId(null)}
        />
      </aside>

      {/* Below lg: bottom-up Drawer */}
      <Drawer
        open={drawerOpen}
        onOpenChange={(open) => {
          if (!open) setOpenWorkoutId(null)
        }}
      >
        <DrawerContent className="lg:hidden">
          {openWorkout ? (
            <div className="flex h-[85vh] flex-col">
              <WorkoutDetailDrawer
                workout={openWorkout}
                collapsed={false}
                onToggleCollapse={() => setDrawerCollapsed((v) => !v)}
                onDeselect={() => setOpenWorkoutId(null)}
              />
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </>
  )
}
