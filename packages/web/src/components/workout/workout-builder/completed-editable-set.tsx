
import { useState, useEffect } from "react"
import { Check, Copy, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePicker } from "../rpe-picker"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type SetData } from "@/lib/api"

export function EditableSetRowInline({
  set,
  exerciseId,
  workoutId,
  isBodyweight,
  onDelete,
  onDuplicate,
}: {
  set: SetData
  exerciseId: string
  workoutId: string
  isBodyweight: boolean
  onDelete: () => void
  onDuplicate: () => void
}) {
  const { toast } = useToast()
  const { updateSet } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const [weight, setWeight] = useState(set.weight ?? 0)
  const [reps, setReps] = useState(set.reps ?? 0)
  const [rpe, setRpe] = useState<number | null>(set.rpe)

  useEffect(() => {
    setWeight(set.weight ?? 0)
    setReps(set.reps ?? 0)
    setRpe(set.rpe)
  }, [set.weight, set.reps, set.rpe])

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg p-2 transition-colors min-w-0",
        set.completed && "bg-success/5",
      )}
    >
      <span className="flex h-8 w-8 items-center justify-center text-xs font-mono text-muted-foreground">
        {set.setNumber}
      </span>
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
            "h-11 w-16 min-w-0 flex-1 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder="lbs"
        />
      )}
      <span className="text-muted-foreground">×</span>
      <input
        type="number"
        value={reps || ""}
        onChange={(e) => setReps(parseInt(e.target.value) || 0)}
        onBlur={() => {
          if (reps !== set.reps)
            updateSet.mutate({ exerciseId, setId: set.id, data: { reps } })
        }}
        className={cn(
          "h-11 w-14 min-w-0 flex-1 rounded-lg border bg-secondary px-2 text-center font-mono text-lg outline-none focus:border-primary",
          set.completed ? "border-success/30" : "border-border",
        )}
        placeholder="reps"
      />
      <RpePicker
        value={rpe}
        onChange={(v) => {
          setRpe(v)
          updateSet.mutate({ exerciseId, setId: set.id, data: { rpe: v } })
        }}
      />
      <button
        onClick={() => {
          updateSet.mutate({
            exerciseId,
            setId: set.id,
            data: {
              completed: !set.completed,
              weight: isBodyweight ? 0 : weight,
              reps,
              rpe,
            },
          })
        }}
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
