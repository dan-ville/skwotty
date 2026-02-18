"use client"

import { useState } from "react"
import { Check, Copy, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePicker } from "../rpe-picker"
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
        "flex items-center gap-2 rounded-lg p-2 transition-colors",
        set.completed && "bg-success/5",
      )}
    >
      <SetTypeBadge setType={set.setType} setNumber={set.setNumber} />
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
            "h-11 w-20 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder={
            previousSet?.weight != null
              ? String(previousSet.weight)
              : weightUnit
          }
        />
      )}
      <span className="w-4 text-center text-muted-foreground">&times;</span>
      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps)
            updateSet.mutate({ exerciseId, setId: set.id, data: { reps } })
        }}
        className={cn(
          "h-11 w-16 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
          set.completed ? "border-success/30" : "border-border",
        )}
        placeholder={
          previousSet?.reps != null ? String(previousSet.reps) : "reps"
        }
      />
      <RpePicker
        value={rpe}
        onChange={(v) => {
          setRpe(v)
          updateSet.mutate({ exerciseId, setId: set.id, data: { rpe: v } })
        }}
      />
      <button
        onClick={completeSet}
        className={cn(
          "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg border transition-all",
          set.completed
            ? "border-success bg-success text-white"
            : "border-border text-muted-foreground hover:border-success hover:text-success",
        )}
      >
        <Check className="h-5 w-5" />
      </button>
      <button
        onClick={onDuplicate}
        className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onDelete}
        className="flex h-11 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground/50 transition-colors hover:text-destructive"
        title="Delete set"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
