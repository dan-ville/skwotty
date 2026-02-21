"use client"

import { useState } from "react"
import { Settings, Plus, Trash2 } from "lucide-react"
import { useToast } from "@/components/ui/toast"
import {
  useWorkout,
  usePreviousExercise,
  type WorkoutExerciseData,
} from "@/lib/api"
import { cn } from "@/lib/utils"
import { MobileSetRow } from "./mobile-set-row"
import { MobileSettingsDrawer } from "./mobile-settings-drawer"

export function MobileExerciseView({
  exercise,
  workoutId,
  onRemove,
  onStartRest,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
  onStartRest: (restSeconds?: number | null) => void
}) {
  const { toast } = useToast()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { addSet, deleteSet } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const { data: previousSets } = usePreviousExercise(exercise.exercise.id)
  const completedCount = exercise.sets.filter((s) => s.completed).length

  return (
    <div>
      {/* Exercise header */}
      <div className="flex items-center gap-2 px-4 py-3">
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
        <button
          onClick={() => setSettingsOpen(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Notes (if any) */}
      {exercise.notes && (
        <div className="px-4 pb-2">
          <p className="text-xs text-muted-foreground italic">
            {exercise.notes}
          </p>
        </div>
      )}

      {/* Column headers */}
      <div
        className={cn(
          "grid items-center gap-1.5 px-2 py-1.5",
          exercise.exercise.isBodyweight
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
        {!exercise.exercise.isBodyweight && (
          <span className="text-[10px] font-medium text-muted-foreground text-center">
            Weight
          </span>
        )}
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Reps
        </span>
        <span />
        <span />
        <span />
        <span />
      </div>

      {/* Set rows */}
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

      {/* Actions */}
      <div className="flex gap-2 px-4 py-3">
        <button
          onClick={() =>
            addSet.mutate({
              exerciseId: exercise.id,
              isBodyweight: exercise.exercise.isBodyweight,
              setCount: exercise.sets.length,
            })
          }
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary"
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

      {/* Settings drawer */}
      <MobileSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        exercise={exercise}
        workoutId={workoutId}
      />
    </div>
  )
}
