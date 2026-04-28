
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
import { GripVertical, Settings, Plus, Trash2, Timer, ArrowLeftRight } from "lucide-react"
import { useToast } from "@/components/ui/toast"
import {
  useWorkout,
  usePreviousExercise,
  type WorkoutExerciseData,
} from "@/lib/api"
import { cn } from "@/lib/utils"
import { MobileSetRow } from "./mobile-set-row"
import { MobileSettingsDrawer } from "./mobile-settings-drawer"
import { NotesTextarea } from "@/components/ui/notes-textarea"

export function MobileExerciseView({
  exercise,
  workoutId,
  onRemove,
  onReplace,
  onStartRest,
  reorderMode,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
  onReplace?: () => void
  onStartRest: (restSeconds?: number | null) => void
  reorderMode?: boolean
}) {
  const { toast } = useToast()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notes, setNotes] = useState(exercise.notes ?? "")
  const { addSet, deleteSet, reorderSets, updateExerciseSettings } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const { data: previousSets } = usePreviousExercise(exercise.exercise.id)
  const completedCount = exercise.sets.filter((s) => s.completed).length

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id })

  const style = { transform: CSS.Transform.toString(transform), transition }

  const setSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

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
      className={cn(isDragging && "z-50 opacity-50 bg-background")}
    >
      {/* Exercise header */}
      <div className="flex items-center gap-2 px-4 py-3">
        {reorderMode && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold truncate">
              {exercise.exercise.name}
            </h2>
            {exercise.isWarmup && (
              <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-500">
                Warm-up
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="capitalize">{exercise.exercise.equipment}</span>
            <span>·</span>
            <span className="font-mono">
              {completedCount}/{exercise.sets.length} sets
            </span>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {onReplace && (
            <button
              onClick={onReplace}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors"
              title="Replace exercise"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={onRemove}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive transition-colors"
            title="Remove exercise"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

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

      {/* Column headers */}
      <div
        className={cn(
          "grid items-center gap-1.5 px-2 py-1.5",
          exercise.isBodyweight
            ? "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
            : "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]",
        )}
      >
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          #
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Prev
        </span>
        {!exercise.isBodyweight && (
          <span className="text-[10px] font-medium text-muted-foreground text-center">
            Weight
          </span>
        )}
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          {exercise.trackDuration ? "Sec" : "Reps"}
        </span>
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Set rows */}
      {(() => {
        const setRows = (
          <div className="px-1 space-y-0.5">
            {exercise.sets.map((set) => (
              <MobileSetRow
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

      {/* Actions */}
      <div className="px-4 py-3">
        <button
          onClick={() =>
            addSet.mutate({
              exerciseId: exercise.id,
              isBodyweight: exercise.isBodyweight,
              setCount: exercise.sets.length,
            })
          }
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
        >
          <Plus className="h-4 w-4" />
          Add Set
        </button>
      </div>

      {/* Settings drawer */}
      <MobileSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        exercise={exercise}
        workoutId={workoutId}
        notes={notes}
        onNotesChange={setNotes}
        onNotesSave={() => {
          if (notes !== (exercise.notes ?? "")) {
            updateExerciseSettings.mutate({
              exerciseEntryId: exercise.id,
              data: { notes },
            })
          }
        }}
      />
    </div>
  )
}
