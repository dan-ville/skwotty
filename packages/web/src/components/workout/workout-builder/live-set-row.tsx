
import { useState } from "react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, Copy, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePickerCompact } from "../rpe-picker"
import { useToast } from "@/components/ui/toast"
import {
  useWorkout,
  type SetData,
  type PreviousSetData,
} from "@/lib/api"

// Rounds a weight to the nearest gym-friendly increment (2.5 lb / kg).
function roundToNearest(value: number, step = 2.5): number {
  return Math.round(value / step) * step
}

export function LiveSetRow({
  set,
  exerciseId,
  workoutId,
  previousSet,
  onComplete,
  onDelete,
  onDuplicate,
  isBodyweight,
  trackDuration,
  weightUnit,
  oneRepMax,
}: {
  set: SetData
  exerciseId: string
  workoutId: string
  previousSet?: PreviousSetData
  onComplete: () => void
  onDelete: () => void
  onDuplicate: () => void
  isBodyweight: boolean
  trackDuration?: boolean
  weightUnit: string
  oneRepMax?: number | null
}) {
  const { toast } = useToast()
  const [weight, setWeight] = useState(set.weight ?? 0)
  const [reps, setReps] = useState(set.reps ?? 0)
  const [durationSec, setDurationSec] = useState(set.durationSec ?? 0)
  const [rpe, setRpe] = useState<number | null>(set.rpe)

  const { updateSet } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: set.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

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
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg transition-colors touch-none",
        isBodyweight
          ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]"
          : "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.5rem_2rem_2rem]",
        set.completed && "bg-success/5",
        isDragging && "z-50 opacity-50 bg-secondary",
      )}
    >
      <span className="text-center text-xs font-mono text-muted-foreground cursor-grab active:cursor-grabbing">
        {set.setNumber}
      </span>
      {!isBodyweight && (() => {
        const hintWeight =
          set.prescribedPct1rm != null && oneRepMax != null
            ? roundToNearest((oneRepMax * set.prescribedPct1rm) / 100, 2.5)
            : null
        const placeholder = hintWeight != null
          ? String(hintWeight)
          : previousSet?.weight != null
            ? String(previousSet.weight)
            : weightUnit
        return (
          <div className="relative w-full">
            <input
              type="number"
              value={weight || ""}
              onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
              onBlur={() => {
                if (weight !== set.weight)
                  updateSet.mutate({ exerciseId, setId: set.id, data: { weight } })
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
                set.completed ? "border-success/30" : set.prescribedPct1rm != null ? "border-primary/40" : "border-border",
              )}
              placeholder={placeholder}
              min={0}
              step={0.5}
            />
            {set.prescribedPct1rm != null ? (
              <span
                className="pointer-events-none absolute -top-1.5 right-1 rounded bg-primary/15 px-1 py-px text-[9px] font-semibold text-primary"
                title={oneRepMax != null ? `${set.prescribedPct1rm}% of ${oneRepMax} ${weightUnit}` : "Set your 1RM to see suggested weight"}
              >
                {set.prescribedPct1rm}%
              </span>
            ) : null}
          </div>
        )
      })()}
      {trackDuration ? (
        <input
          type="number"
          value={durationSec || ""}
          onChange={(e) => setDurationSec(parseInt(e.target.value) || 0)}
          onBlur={() => {
            if (durationSec !== set.durationSec)
              updateSet.mutate({ exerciseId, setId: set.id, data: { durationSec } })
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder="sec"
          min={0}
        />
      ) : (
        <input
          type="number"
          value={reps || ""}
          onChange={(e) => setReps(parseInt(e.target.value) || 0)}
          onBlur={() => {
            if (reps !== set.reps)
              updateSet.mutate({ exerciseId, setId: set.id, data: { reps } })
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
            set.completed ? "border-success/30" : "border-border",
          )}
          placeholder={
            previousSet?.reps != null ? String(previousSet.reps) : "reps"
          }
          min={1}
        />
      )}
      <RpePickerCompact
        value={rpe}
        onChange={(v) => {
          setRpe(v)
          updateSet.mutate({ exerciseId, setId: set.id, data: { rpe: v } })
        }}
      />
      <button
        onClick={completeSet}
        onPointerDown={(e) => e.stopPropagation()}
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
        onPointerDown={(e) => e.stopPropagation()}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground/50 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onDelete}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive"
        title="Delete set"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
