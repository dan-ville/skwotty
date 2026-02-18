"use client"

import { useState } from "react"
import { Check, Copy, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePickerCompact } from "../rpe-picker"
import { SetTypeBadge } from "../set-type-badge"
import { useToast } from "@/components/ui/toast"
import {
  useWorkout,
  type SetData,
  type PreviousSetData,
} from "@/lib/api"

export function LiveSetRow({
  set,
  exerciseId,
  workoutId,
  previousSet,
  onComplete,
  onDelete,
  onDuplicate,
  isBodyweight,
  weightUnit,
}: {
  set: SetData
  exerciseId: string
  workoutId: string
  previousSet?: PreviousSetData
  onComplete: () => void
  onDelete: () => void
  onDuplicate: () => void
  isBodyweight: boolean
  weightUnit: string
}) {
  const { toast } = useToast()
  const [weight, setWeight] = useState(set.weight ?? 0)
  const [reps, setReps] = useState(set.reps ?? 0)
  const [rpe, setRpe] = useState<number | null>(set.rpe)

  const { updateSet } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })

  function completeSet() {
    updateSet.mutate({
      exerciseId,
      setId: set.id,
      data: {
        weight: isBodyweight ? 0 : weight,
        reps,
        rpe,
        completed: !set.completed,
      },
    })
    if (!set.completed) onComplete()
  }

  return (
    <div
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg transition-colors",
        isBodyweight
          ? "grid-cols-[2rem_2.5rem_1fr_3rem_2.5rem_2rem_2rem]"
          : "grid-cols-[2rem_2.5rem_1fr_1fr_3rem_2.5rem_2rem_2rem]",
        set.completed && "bg-success/5",
      )}
    >
      <span className="text-center text-xs font-mono text-muted-foreground">
        {set.setNumber}
      </span>
      <SetTypeBadge setType={set.setType} variant="button" />
      {!isBodyweight && (
        <input
          type="number"
          value={weight || ""}
          onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
          onBlur={() => {
            if (weight !== set.weight)
              updateSet.mutate({ exerciseId, setId: set.id, data: { weight } })
          }}
          className={cn(
            "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder={
            previousSet?.weight != null
              ? String(previousSet.weight)
              : weightUnit
          }
          min={0}
          step={2.5}
        />
      )}
      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps)
            updateSet.mutate({ exerciseId, setId: set.id, data: { reps } })
        }}
        className={cn(
          "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
          set.completed ? "border-success/30" : "border-border",
        )}
        placeholder={
          previousSet?.reps != null ? String(previousSet.reps) : "reps"
        }
        min={1}
      />
      <RpePickerCompact
        value={rpe}
        onChange={(v) => {
          setRpe(v)
          updateSet.mutate({ exerciseId, setId: set.id, data: { rpe: v } })
        }}
      />
      <button
        onClick={completeSet}
        className={cn(
          "flex h-8 w-full items-center justify-center rounded border transition-all",
          set.completed
            ? "border-success bg-success text-white"
            : "border-border text-muted-foreground hover:border-success hover:text-success",
        )}
      >
        <Check className="h-4 w-4" />
      </button>
      <button
        onClick={onDuplicate}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground/50 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onDelete}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive"
        title="Delete set"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
