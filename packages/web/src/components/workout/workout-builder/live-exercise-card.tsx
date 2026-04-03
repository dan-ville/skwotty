
import { useState } from "react"
import { useSortable } from "@dnd-kit/sortable"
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
import { CSS } from "@dnd-kit/utilities"
import {
  GripVertical,
  Plus,
  Trash2,
  Settings,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, usePreviousExercise, type WorkoutExerciseData } from "@/lib/api"
import { supersetColors } from "../constants"
import { LiveSetRow } from "./live-set-row"
import { LiveExerciseSettingsPanel } from "./live-exercise-settings"

export function LiveExerciseCard({
  exercise,
  workoutId,
  onRemove,
  onStartRest,
  isWarmupCard,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
  onStartRest: (restSeconds?: number | null) => void
  isWarmupCard?: boolean
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const { toast } = useToast()
  const { addSet, deleteSet, reorderSets } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const { data: previousSets } = usePreviousExercise(exercise.exercise.id)
  const completedCount = exercise.sets.filter((s) => s.completed).length

  const setSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id })
  const style = { transform: CSS.Transform.toString(transform), transition }

  function handleSetDragEnd(event: DragEndEvent) {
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

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border",
        "overflow-hidden",
        isWarmupCard
          ? "border-amber-500/30 bg-amber-500/5"
          : "border-border bg-card",
        isDragging && "z-50 opacity-50",
        exercise.supersetGroup != null &&
          `border-l-4 ${supersetColors[((exercise.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
      )}
    >
      <div className="flex w-full items-center gap-3 p-4">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex flex-1 items-center gap-3"
        >
          <div className="flex-1 text-left">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{exercise.exercise.name}</h3>
              {isWarmupCard && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-500">
                  Warm-up
                </span>
              )}
              {exercise.supersetGroup != null && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {String.fromCharCode(64 + exercise.supersetGroup)}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground capitalize">
              {exercise.exercise.equipment}
            </p>
          </div>
          <span className="text-sm font-medium text-muted-foreground">
            {completedCount}/{exercise.sets.length}
          </span>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            setShowSettings(!showSettings)
          }}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            showSettings
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:text-foreground",
          )}
          title="Exercise settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Notes — always visible when present */}
      {exercise.notes ? (
        <p className="mx-4 mb-2 text-sm text-muted-foreground italic">{exercise.notes}</p>
      ) : null}

      {showSettings && (
        <LiveExerciseSettingsPanel exercise={exercise} workoutId={workoutId} />
      )}

      {!collapsed && (
        <div className="border-t border-border px-2 pb-3">
          <div
            className={cn(
              "grid items-center gap-1.5 px-1 py-2",
              exercise.exercise.isBodyweight
                ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]"
                : "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]",
            )}
          >
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              Set
            </span>
            {!exercise.exercise.isBodyweight && (
              <span className="text-[10px] font-medium text-muted-foreground text-center">
                {exercise.weightUnit === "kg" ? "kg" : "lbs"}
              </span>
            )}
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              Reps
            </span>
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              RPE
            </span>
            <span />
            <span />
            <span />
          </div>
          <DndContext
            sensors={setSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleSetDragEnd}
          >
            <SortableContext
              items={exercise.sets.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="relative space-y-1">
                {exercise.sets.map((set) => (
                  <LiveSetRow
                    key={set.id}
                    set={set}
                    exerciseId={exercise.id}
                    workoutId={workoutId}
                    previousSet={previousSets?.find(
                      (p) => p.setNumber === set.setNumber,
                    )}
                    isBodyweight={exercise.exercise.isBodyweight}
                    weightUnit={exercise.weightUnit ?? "lbs"}
                    onComplete={() => onStartRest(exercise.restSeconds)}
                    onDelete={() =>
                      deleteSet.mutate({ exerciseId: exercise.id, setId: set.id })
                    }
                    onDuplicate={() =>
                      addSet.mutate({
                        exerciseId: exercise.id,
                        isBodyweight: exercise.exercise.isBodyweight,
                        setCount: exercise.sets.length,
                        weight: set.weight,
                        reps: set.reps,
                        rpe: set.rpe,
                        setType: set.setType,
                      })
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          <div className="mt-2 flex gap-2 px-2">
            <button
              onClick={() =>
                addSet.mutate({
                  exerciseId: exercise.id,
                  isBodyweight: exercise.exercise.isBodyweight,
                  setCount: exercise.sets.length,
                })
              }
              className="flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
            >
              <Plus className="h-4 w-4" />
              Add Set
            </button>
            <button
              onClick={onRemove}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
