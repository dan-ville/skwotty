import { useProgramWorkouts } from "@/lib/api"
import { Drawer, DrawerContent } from "@/components/ui/drawer"
import { useIsBelowLg } from "@/hooks/use-mobile"
import { WorkoutBuilderDrawer } from "../workout-builder-drawer"

// Page-level wrapper for the workout-builder panel.
// - lg+ (desktop): persistent right-hand sidebar pinned to the viewport edge,
//   full height. The page-level container reserves right padding so chrome
//   doesn't go under it.
// - Below lg: opens as a bottom-up shadcn Drawer when a workout is selected.
//   Closing the drawer deselects the workout.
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
  // The vaul Drawer renders a full-viewport overlay that ignores responsive
  // utility classes, so we must conditionally mount the entire Drawer tree —
  // gating only DrawerContent leaves the scrim covering lg+ users.
  const isBelowLg = useIsBelowLg()

  return (
    <>
      {/* lg+: fixed right-hand sidebar */}
      <aside
        className={`fixed top-0 right-0 z-30 hidden h-svh lg:flex ${
          collapsed ? "w-12" : "w-[28rem] xl:w-[32rem]"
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

      {/* Below lg: bottom-up Drawer. Only mounts the contents when a workout is selected. */}
      {isBelowLg ? (
        <Drawer
          open={!!workout}
          onOpenChange={(open) => {
            if (!open) onDeselect()
          }}
        >
          <DrawerContent>
            {workout ? (
              <div className="flex h-[85vh] flex-col">
                <WorkoutBuilderDrawer
                  workout={workout}
                  programId={programId}
                  collapsed={false}
                  onToggleCollapse={onToggleCollapse}
                  onDeselect={onDeselect}
                />
              </div>
            ) : null}
          </DrawerContent>
        </Drawer>
      ) : null}
    </>
  )
}
