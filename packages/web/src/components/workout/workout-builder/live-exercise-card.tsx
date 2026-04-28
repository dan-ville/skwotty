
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
  Timer,
  ArrowLeftRight,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, usePreviousExercise, type WorkoutExerciseData } from "@/lib/api"
import { supersetColors } from "../constants"
import { LiveSetRow } from "./live-set-row"
import { LiveExerciseSettingsPanel } from "./live-exercise-settings"
import { NotesTextarea } from "@/components/ui/notes-textarea"

export function LiveExerciseCard({
  exercise,
  workoutId,
  onRemove,
  onReplace,
  onStartRest,
  isWarmupCard,
  reorderMode,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
  onReplace?: () => void
  onStartRest: (restSeconds?: number | null) => void
  isWarmupCard?: boolean
  reorderMode?: boolean
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [notes, setNotes] = useState(exercise.notes ?? "")
  const { toast } = useToast()
  const { addSet, deleteSet, reorderSets, updateExerciseSettings } = useWorkout(workoutId, {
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
        {reorderMode && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        )}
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
        <div className="flex items-center gap-0.5">
          {onReplace && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onReplace()
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              title="Replace exercise"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive transition-colors"
            title="Remove exercise"
          >
            <Trash2 className="h-4 w-4" />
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
      </div>

      {showSettings && (
        <LiveExerciseSettingsPanel exercise={exercise} workoutId={workoutId} />
      )}

      {!collapsed && (
        <>
        {/* Inline notes + rest timer */}
        <div className="px-4 pb-2 space-y-1">
          <NotesTextarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes !== (exercise.notes ?? "")) {
                updateExerciseSettings.mutate({
                  exerciseEntryId: exercise.id,
                  data: { notes },
                })
              }
            }}
          />
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Timer className="h-3.5 w-3.5" />
            <span className="font-mono">
              Rest: {exercise.restSeconds ? `${Math.floor(exercise.restSeconds / 60)}m ${exercise.restSeconds % 60}s` : "Off"}
            </span>
          </div>
        </div>
        <div className="border-t border-border px-2 pb-3">
          <div
            className={cn(
              "grid items-center gap-1.5 px-1 py-2",
              exercise.isBodyweight
                ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]"
                : "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]",
            )}
          >
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              Set
            </span>
            {!exercise.isBodyweight && (
              <span className="text-[10px] font-medium text-muted-foreground text-center">
                {exercise.weightUnit === "kg" ? "kg" : "lbs"}
              </span>
            )}
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              {exercise.trackDuration ? "Sec" : "Reps"}
            </span>
            <span className="text-[10px] font-medium text-muted-foreground text-center">
              RPE
            </span>
            <span />
            <span />
            <span />
          </div>
          {(() => {
            const setRows = (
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
                    isBodyweight={exercise.isBodyweight}
                    trackDuration={exercise.trackDuration}
                    weightUnit={exercise.weightUnit ?? "lbs"}
                    onComplete={() => onStartRest(exercise.restSeconds)}
                    onDelete={() =>
                      deleteSet.mutate({ exerciseId: exercise.id, setId: set.id })
                    }
                    onDuplicate={() =>
                      addSet.mutate({
                        exerciseId: exercise.id,
                        isBodyweight: exercise.isBodyweight,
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
            )
            return reorderMode ? (
              <DndContext
                sensors={setSensors}
                collisionDetection={closestCenter}
                onDragEnd={handleSetDragEnd}
              >
                <SortableContext
                  items={exercise.sets.map((s) => s.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {setRows}
                </SortableContext>
              </DndContext>
            ) : setRows
          })()}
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
        </div>
        </>
      )}
    </div>
  )
}
