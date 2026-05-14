import { useProgramWorkouts } from "@/lib/api"
import { WorkoutBuilderDrawer } from "../workout-builder-drawer"

// Page-level wrapper that pins the workout-builder panel to the right edge of the
// viewport (desktop) or slides it in over the calendar (mobile). The page-level
// container in the route component is responsible for reserving right padding so
// page chrome (header, KPIs, tab nav) doesn't go under this sidebar.
export function ProgramBuilderSidebar({
  programId,
  selectedWorkoutId,
  onDeselect,
  collapsed,
  onToggleCollapse,
}: {
  programId: string
  selectedWorkoutId: string | null
  onDeselect: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const pw = useProgramWorkouts(programId)
  const workout = selectedWorkoutId
    ? pw.data.find((w) => w.id === selectedWorkoutId) ?? null
    : null

  return (
    <>
      {/* Desktop: fixed to the right edge of the viewport, full height */}
      <aside
        className={`fixed top-0 right-0 z-30 hidden h-svh md:flex ${
          collapsed ? "w-12" : "w-[28rem] lg:w-[32rem]"
        }`}
      >
        <WorkoutBuilderDrawer
          workout={workout}
          programId={programId}
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
          onDeselect={onDeselect}
        />
      </aside>

      {/* Mobile: slides in over the page (between TopBar and BottomNav) when a workout is selected */}
      {workout ? (
        <aside className="fixed inset-x-0 bottom-20 top-14 z-30 flex md:hidden">
          <WorkoutBuilderDrawer
            workout={workout}
            programId={programId}
            collapsed={false}
            onToggleCollapse={onToggleCollapse}
            onDeselect={onDeselect}
          />
        </aside>
      ) : null}
    </>
  )
}
