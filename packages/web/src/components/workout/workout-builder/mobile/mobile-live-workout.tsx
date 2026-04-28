
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { X, Check, Timer, Plus, Dumbbell, Flame, ArrowUpDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/utils"
import { useWorkout, type WorkoutData } from "@/lib/api"
import { MobileExerciseView } from "./mobile-exercise-view"
import { StickyRestTimer } from "./sticky-rest-timer"

type MobileLiveWorkoutProps = {
  data: WorkoutData
  workoutId: string
  timerSeconds: number
  isResting: boolean
  restSeconds: number
  reorderMode: boolean
  onToggleReorder: () => void
  onReplaceExercise: (exerciseEntryId: string) => void
  onStartRest: (restSeconds?: number | null) => void
  onSkipRest: () => void
  onAdjustRest: (delta: number) => void
  onShowComplete: () => void
  onShowCancel: () => void
  onAddExercise: (isWarmup: boolean) => void
  workout: ReturnType<typeof useWorkout>
}

export function MobileLiveWorkout({
  data,
  workoutId,
  timerSeconds,
  isResting,
  restSeconds,
  reorderMode,
  onToggleReorder,
  onReplaceExercise,
  onStartRest,
  onSkipRest,
  onAdjustRest,
  onShowComplete,
  onShowCancel,
  onAddExercise,
  workout,
}: MobileLiveWorkoutProps) {
  const sortedExercises = [...data.exercises].sort((a, b) => a.order - b.order)
  const warmupExercises = sortedExercises.filter((e) => e.isWarmup)
  const workingExercises = sortedExercises.filter((e) => !e.isWarmup)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  function handleExerciseDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const allExercises = [...data.exercises].sort((a, b) => a.order - b.order)
    const activeEx = allExercises.find((e) => e.id === active.id)
    if (!activeEx) return

    // Only reorder within the same section (warmup or working)
    const sectionExercises = allExercises.filter(
      (e) => e.isWarmup === activeEx.isWarmup,
    )
    const otherExercises = allExercises.filter(
      (e) => e.isWarmup !== activeEx.isWarmup,
    )
    const oldIndex = sectionExercises.findIndex((e) => e.id === active.id)
    const newIndex = sectionExercises.findIndex((e) => e.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reordered = [...sectionExercises]
    const [moved] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, moved)

    const combined = activeEx.isWarmup
      ? [...reordered, ...otherExercises]
      : [...otherExercises, ...reordered]
    workout.reorderExercises.mutate(combined.map((e) => e.id))
  }

  return (
    <div>
      {/* Sticky header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background px-3 py-2.5">
        <button
          onClick={onShowCancel}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 min-w-0 mx-2">
          <h1 className="text-sm font-semibold truncate">{data.name}</h1>
          <div className="flex items-center gap-1 text-muted-foreground shrink-0">
            <Timer className="h-3.5 w-3.5" />
            <span className="font-mono text-sm font-bold text-foreground">
              {formatDuration(timerSeconds)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleReorder}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
              reorderMode
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground",
            )}
            title={reorderMode ? "Done reordering" : "Reorder"}
          >
            <ArrowUpDown className="h-4 w-4" />
          </button>
          <button
            onClick={onShowComplete}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-success px-3 text-sm font-semibold text-white"
          >
            <Check className="h-4 w-4" />
            Finish
          </button>
        </div>
      </div>

      {/* Rest timer — fixed above bottom nav */}
      {isResting && (
        <div className="fixed bottom-14 left-0 right-0 z-40">
          <StickyRestTimer restSeconds={restSeconds} onSkip={onSkipRest} onAdjust={onAdjustRest} />
        </div>
      )}

      {/* Exercise list */}
      {sortedExercises.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 p-6 pt-20">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
            <Dumbbell className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="text-center text-muted-foreground">
            Add your first exercise to get started
          </p>
          <button
            onClick={() => onAddExercise(false)}
            className="flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-white"
          >
            <Plus className="h-5 w-5" />
            Add Exercise
          </button>
        </div>
      ) : (
        <div className="pb-24">
          {(() => {
            const renderExercise = (exercise: WorkoutData["exercises"][number]) => (
              <MobileExerciseView
                key={exercise.id}
                exercise={exercise}
                workoutId={workoutId}
                reorderMode={reorderMode}
                onRemove={() => {
                  if (confirm(`Remove ${exercise.exercise.name}?`))
                    workout.removeExercise.mutate(exercise.id)
                }}
                onReplace={() => onReplaceExercise(exercise.id)}
                onStartRest={onStartRest}
              />
            )

            const warmupSection = warmupExercises.length > 0 && (
              <>
                <div className="flex items-center gap-2 px-4 pt-3 pb-1">
                  <Flame className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-500">
                    Warm Up
                  </h2>
                </div>
                {warmupExercises.map(renderExercise)}
              </>
            )

            const addWarmup = (
              <div className="px-4 py-2">
                <button
                  onClick={() => onAddExercise(true)}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/40 text-sm font-medium text-amber-500/70 transition-colors hover:border-amber-500 hover:text-amber-500"
                >
                  <Plus className="h-4 w-4" />
                  Add Warm Up
                </button>
              </div>
            )

            const workingLabel = workingExercises.length > 0 && warmupExercises.length > 0 && (
              <div className="px-4 pt-2 pb-1">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Working Sets
                </h2>
              </div>
            )

            const workingSection = workingExercises.map(renderExercise)

            return reorderMode ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleExerciseDragEnd}
              >
                <SortableContext
                  items={warmupExercises.map((e) => e.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {warmupSection}
                </SortableContext>
                {addWarmup}
                {workingLabel}
                <SortableContext
                  items={workingExercises.map((e) => e.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {workingSection}
                </SortableContext>
              </DndContext>
            ) : (
              <>
                {warmupSection}
                {addWarmup}
                {workingLabel}
                {workingSection}
              </>
            )
          })()}

          {/* Add Exercise button */}
          <div className="px-4 py-2">
            <button
              onClick={() => onAddExercise(false)}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary text-lg font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Plus className="h-6 w-6" />
              Add Exercise
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
