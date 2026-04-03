
import { useState, useEffect } from "react"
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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVertical, Plus, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type WorkoutExerciseData } from "@/lib/api"
import { EditableSetRowInline } from "./completed-editable-set"

export function EditableExerciseCard({
  exercise,
  workoutId,
  onRemove,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
}) {
  const { toast } = useToast()
  const { updateSet, addSet, deleteSet, reorderSets } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const [notes, setNotes] = useState(exercise.notes || "")

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id })
  const cardStyle = { transform: CSS.Transform.toString(transform), transition }

  const setSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  useEffect(() => {
    setNotes(exercise.notes || "")
  }, [exercise.notes])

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
      style={cardStyle}
      className={cn(
        "rounded-xl border border-border bg-card overflow-hidden",
        isDragging && "z-50 opacity-50",
      )}
    >
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h3 className="font-semibold">{exercise.exercise.name}</h3>
          <p className="text-xs text-muted-foreground capitalize">
            {exercise.exercise.equipment}
          </p>
        </div>
        <button
          onClick={onRemove}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
          title="Remove exercise"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="border-t border-border px-2 pb-3">
        <div className="flex items-center gap-2 px-2 py-2 text-xs font-medium text-muted-foreground min-w-0">
          <span className="w-8 shrink-0 text-center">Set</span>
          {!exercise.exercise.isBodyweight && (
            <span className="flex-1 min-w-0 text-center">Weight</span>
          )}
          <span className="mx-2 shrink-0" />
          <span className="flex-1 min-w-0 text-center">Reps</span>
          <span className="w-14 shrink-0 text-center">RPE</span>
          <span className="w-11 shrink-0" />
          <span className="w-8 shrink-0" />
          <span className="w-8 shrink-0" />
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
                <EditableSetRowInline
                  key={set.id}
                  set={set}
                  exerciseId={exercise.id}
                  workoutId={workoutId}
                  isBodyweight={exercise.exercise.isBodyweight}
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
        <div className="mt-2 px-2">
          <button
            onClick={() =>
              addSet.mutate({
                exerciseId: exercise.id,
                isBodyweight: exercise.exercise.isBodyweight,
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
    </div>
  )
}
