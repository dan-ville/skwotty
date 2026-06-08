// packages/web/src/components/workout/workout-builder/set-rows-list.tsx

import { useFormContext, useFieldArray } from "react-hook-form"
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { v4 as uuid } from "uuid"
import type { WorkoutBuilderFormData } from "./types"
import { SetRow } from "./set-row"
import { getSetRowCapabilities, setRowGridColumns } from "./capabilities"
import { useBatchSetController, useLiveSetController } from "./use-set-controller"
import { useWorkout, usePreviousExercise, type WorkoutExerciseData, type PreviousSetData } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import type { BuilderMode } from "./index"

export function BatchSetRowsList({
  exerciseIndex,
  isBodyweight,
  weightUnit = "lbs",
  defaultToPercent = false,
}: {
  exerciseIndex: number
  isBodyweight: boolean
  weightUnit?: string
  defaultToPercent?: boolean
}) {
  const { control, watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const { fields, append, remove, insert, move } = useFieldArray({
    control,
    name: `exercises.${exerciseIndex}.sets`,
  })

  const sets = watch(`exercises.${exerciseIndex}.sets`)
  const workingSets = sets?.filter((s) => s.setType !== "warmup") ?? []
  const allPercent = workingSets.length > 0 && workingSets.every((s) => s.prescribedPct1rm != null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = fields.findIndex((f) => f.uid === active.id)
    const newIndex = fields.findIndex((f) => f.uid === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    move(oldIndex, newIndex)
    const moved = watch(`exercises.${exerciseIndex}.sets`)
    moved.forEach((_, i) => {
      setValue(`exercises.${exerciseIndex}.sets.${i}.setNumber`, i + 1)
    })
  }

  return (
    <div className="mt-3">
      <BatchColumnHeader isBodyweight={isBodyweight} weightUnit={weightUnit} allPercent={allPercent} />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={fields.map((f) => f.uid)} strategy={verticalListSortingStrategy}>
          {fields.map((field, setIndex) => (
            <BatchRow
              key={field.id}
              exerciseIndex={exerciseIndex}
              setIndex={setIndex}
              isBodyweight={isBodyweight}
              weightUnit={weightUnit}
              canRemove={fields.length > 1}
              allPercent={allPercent}
              onDuplicate={() => {
                const current = sets[setIndex]
                if (!current) return
                insert(setIndex + 1, {
                  uid: uuid(),
                  setNumber: setIndex + 2,
                  setType: current.setType,
                  weight: current.weight,
                  reps: current.reps,
                  rpe: current.rpe,
                  prescribedPct1rm: current.prescribedPct1rm,
                  skipped: false,
                })
              }}
              onRemove={() => remove(setIndex)}
            />
          ))}
        </SortableContext>
      </DndContext>

      <button
        type="button"
        onClick={() =>
          append({
            uid: uuid(),
            setNumber: fields.length + 1,
            setType: "working",
            weight: null,
            reps: null,
            rpe: null,
            prescribedPct1rm: defaultToPercent ? 75 : null,
            skipped: false,
          })
        }
        className="mt-1.5 flex h-8 w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Set
      </button>
    </div>
  )
}

function BatchRow({
  exerciseIndex,
  setIndex,
  isBodyweight,
  weightUnit,
  canRemove,
  allPercent,
  onDuplicate,
  onRemove,
}: {
  exerciseIndex: number
  setIndex: number
  isBodyweight: boolean
  weightUnit: string
  canRemove: boolean
  allPercent: boolean
  onDuplicate: () => void
  onRemove: () => void
}) {
  const controller = useBatchSetController({ exerciseIndex, setIndex })
  const capabilities = getSetRowCapabilities("template", { isBodyweight })

  // Wire the list-owned actions onto the controller's callbacks.
  const callbacks = {
    ...controller.callbacks,
    onDuplicate,
    onRemove,
  }

  return (
    <SetRow
      value={controller.value}
      callbacks={callbacks}
      capabilities={capabilities}
      weightUnit={weightUnit}
      canRemove={canRemove}
      allPercent={allPercent}
    />
  )
}

function BatchColumnHeader({ isBodyweight, weightUnit, allPercent }: { isBodyweight: boolean; weightUnit: string; allPercent: boolean }) {
  return (
    <div
      className={cn(
        "grid items-center gap-1.5 px-1 mb-1",
        isBodyweight
          ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2rem_2rem]"
          : "grid-cols-[2rem_minmax(0,1fr)_1.5rem_minmax(0,1fr)_3rem_2rem_2rem]",
      )}
    >
      <span className="text-[10px] font-medium text-muted-foreground text-center">Set</span>
      {!isBodyweight && (
        <>
          <span className={cn("text-[10px] font-medium text-center", allPercent ? "text-primary" : "text-muted-foreground")}>
            {allPercent ? "% of 1RM" : weightUnit === "kg" ? "kg" : "lbs"}
          </span>
          <span />
        </>
      )}
      <span className="text-[10px] font-medium text-muted-foreground text-center">Reps</span>
      <span className="text-[10px] font-medium text-muted-foreground text-center">RPE</span>
      <span />
      <span />
    </div>
  )
}

export function LiveSetRowsList({
  exercise,
  workoutId,
  mode,
  reorderMode,
  oneRepMax,
  mobile,
  onCompletedTransition,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  mode: Extract<BuilderMode, "live" | "completed">
  reorderMode?: boolean
  oneRepMax?: number | null
  mobile?: boolean
  onCompletedTransition?: () => void
}) {
  const { toast } = useToast()
  const { addSet, reorderSets, data: workoutData } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const { data: previousSets } = usePreviousExercise(exercise.exercise.id)

  // "Skipped" only carries meaning relative to a prescription, so the skip
  // action is hidden unless the workout came from a template/blueprint or a
  // program (an ad-hoc Quick Workout has nothing to deviate from).
  const hasPrescriptionSource =
    workoutData?.sourceBlueprintId != null || workoutData?.programWorkoutId != null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const setIds = exercise.sets.map((s) => s.id)
    const oldIndex = setIds.indexOf(active.id as string)
    const newIndex = setIds.indexOf(over.id as string)
    if (oldIndex === -1 || newIndex === -1) return
    const reordered = [...setIds]
    const [moved] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, moved)
    reorderSets.mutate({ exerciseId: exercise.id, setIds: reordered })
  }

  const effectiveReorder = mode === "completed" ? true : !!reorderMode

  const rows = (
    <div className="relative space-y-1">
      {exercise.sets.map((s) => (
        <LiveRow
          key={s.id}
          set={s}
          exercise={exercise}
          workoutId={workoutId}
          mode={mode}
          reorderMode={effectiveReorder}
          oneRepMax={oneRepMax}
          mobile={mobile}
          hasPrescriptionSource={hasPrescriptionSource}
          previousSet={previousSets?.find((p) => p.setNumber === s.setNumber)}
          onCompletedTransition={onCompletedTransition}
        />
      ))}
    </div>
  )

  return (
    <>
      <LiveColumnHeader exercise={exercise} mode={mode} mobile={mobile} hasPrescriptionSource={hasPrescriptionSource} />
      {effectiveReorder ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={exercise.sets.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            {rows}
          </SortableContext>
        </DndContext>
      ) : rows}
      <div className="mt-2 px-2">
        <button
          onClick={() =>
            addSet.mutate({
              exerciseId: exercise.id,
              isBodyweight: exercise.isBodyweight,
              setCount: exercise.sets.length,
            })
          }
          className="flex h-10 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
        >
          <Plus className="h-4 w-4" />
          Add Set
        </button>
      </div>
    </>
  )
}

function LiveRow({
  set,
  exercise,
  workoutId,
  mode,
  reorderMode,
  oneRepMax,
  mobile,
  hasPrescriptionSource,
  previousSet,
  onCompletedTransition,
}: {
  set: WorkoutExerciseData["sets"][number]
  exercise: WorkoutExerciseData
  workoutId: string
  mode: Extract<BuilderMode, "live" | "completed">
  reorderMode?: boolean
  oneRepMax?: number | null
  mobile?: boolean
  hasPrescriptionSource?: boolean
  previousSet?: PreviousSetData
  onCompletedTransition?: () => void
}) {
  const controller = useLiveSetController({
    set,
    exerciseId: exercise.id,
    workoutId,
    isBodyweight: exercise.isBodyweight,
    setCount: exercise.sets.length,
    onCompletedTransition,
  })
  const capabilities = getSetRowCapabilities(mode, {
    isBodyweight: exercise.isBodyweight,
    trackDuration: exercise.trackDuration,
    mobile,
    reorderMode,
    hasPrescriptionSource,
  })

  return (
    <SetRow
      value={controller.value}
      callbacks={controller.callbacks}
      capabilities={capabilities}
      weightUnit={exercise.weightUnit ?? "lbs"}
      oneRepMax={oneRepMax}
      previousSet={previousSet ?? undefined}
    />
  )
}

function LiveColumnHeader({
  exercise,
  mode,
  mobile,
  hasPrescriptionSource,
}: {
  exercise: WorkoutExerciseData
  mode: Extract<BuilderMode, "live" | "completed">
  mobile?: boolean
  hasPrescriptionSource?: boolean
}) {
  if (mobile) return null // mobile uses an inline header inside MobileExerciseView shell — leave that responsibility to the host until Task 8.

  // Reuse the row's column derivation so labels stay aligned with the inputs
  // even when the skip column appears (prescribed live/completed workouts).
  const c = getSetRowCapabilities(mode, {
    isBodyweight: exercise.isBodyweight,
    trackDuration: exercise.trackDuration,
    hasPrescriptionSource,
  })
  // Trailing columns have no header label (check + skip + duplicate + remove).
  const trailing =
    (c.showCompleteCheck ? 1 : 0) + (c.showSkipAction ? 1 : 0) + (c.showRowActions ? 2 : 0)

  return (
    <div
      className="grid items-center gap-1.5 px-1 py-2"
      style={{ gridTemplateColumns: setRowGridColumns(c) }}
    >
      <span className="text-[10px] font-medium text-muted-foreground text-center">Set</span>
      {c.showWeight && (
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          {exercise.weightUnit === "kg" ? "kg" : "lbs"}
        </span>
      )}
      <span className="text-[10px] font-medium text-muted-foreground text-center">
        {exercise.trackDuration ? "Sec" : "Reps"}
      </span>
      {c.showRpe && (
        <span className="text-[10px] font-medium text-muted-foreground text-center">RPE</span>
      )}
      {Array.from({ length: trailing }).map((_, i) => (
        <span key={i} />
      ))}
    </div>
  )
}
