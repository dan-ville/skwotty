
import { useState } from "react"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, Copy, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { RpePickerCompact } from "../../rpe-picker"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type SetData, type PreviousSetData } from "@/lib/api"

function roundToNearest(value: number, step = 2.5): number {
  return Math.round(value / step) * step
}

export function MobileSetRow({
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

  function fillFromPrevious() {
    if (!previousSet) return
    if (previousSet.weight != null && !isBodyweight) {
      setWeight(previousSet.weight)
      updateSet.mutate({
        exerciseId,
        setId: set.id,
        data: { weight: previousSet.weight },
      })
    }
    if (previousSet.reps != null) {
      setReps(previousSet.reps)
      updateSet.mutate({
        exerciseId,
        setId: set.id,
        data: { reps: previousSet.reps },
      })
    }
  }

  const hasPrevious =
    previousSet && (previousSet.weight != null || previousSet.reps != null)
  const previousLabel = previousSet
    ? [
        !isBodyweight && previousSet.weight != null ? previousSet.weight : null,
        previousSet.reps != null ? previousSet.reps : null,
      ]
        .filter(Boolean)
        .join(" × ")
    : null

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg transition-colors touch-none",
        isBodyweight
          ? "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]"
          : "grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem_2rem_1.5rem_1.5rem]",
        set.completed && "bg-muted/50",
        isDragging && "z-50 opacity-50 bg-secondary",
      )}
    >
      <span className="text-center text-xs font-mono text-muted-foreground cursor-grab active:cursor-grabbing">
        {set.setNumber}
      </span>
      {/* Previous set — ghost button to fill */}
      <button
        type="button"
        onClick={fillFromPrevious}
        onPointerDown={(e) => e.stopPropagation()}
        disabled={!hasPrevious}
        className={cn(
          "h-10 min-w-0 truncate rounded px-1 text-center font-mono text-xs transition-colors",
          hasPrevious
            ? "text-muted-foreground/60 hover:bg-secondary hover:text-foreground"
            : "text-muted-foreground/20 cursor-default",
        )}
      >
        {previousLabel || "—"}
      </button>
      {!isBodyweight && (() => {
        const hintWeight =
          set.prescribedPct1rm != null && oneRepMax != null
            ? roundToNearest((oneRepMax * set.prescribedPct1rm) / 100, 2.5)
            : null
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
                "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors",
                set.completed
                  ? "border-border/50"
                  : set.prescribedPct1rm != null
                    ? "border-primary/40"
                    : "border-transparent focus:border-primary",
              )}
              placeholder={hintWeight != null ? String(hintWeight) : weightUnit}
              min={0}
              step={2.5}
            />
            {set.prescribedPct1rm != null ? (
              <span
                className="pointer-events-none absolute -top-1.5 right-0 rounded bg-primary/15 px-1 py-px text-[9px] font-semibold text-primary"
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
            "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors",
            set.completed
              ? "border-success/30"
              : "border-transparent focus:border-primary",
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
            "h-10 w-full min-w-0 bg-transparent px-1 text-center font-mono text-sm outline-none border-b transition-colors",
            set.completed
              ? "border-success/30"
              : "border-transparent focus:border-primary",
          )}
          placeholder="reps"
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
          "flex h-8 w-full items-center justify-center rounded-md transition-all",
          set.completed
            ? "bg-success text-white"
            : "border border-border text-muted-foreground hover:border-success hover:text-success",
        )}
      >
        <Check className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={onDuplicate}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex h-8 w-full items-center justify-center rounded text-muted-foreground/40 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3 w-3" />
      </button>
      <button
        onClick={onDelete}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex h-8 w-full items-center justify-center rounded text-muted-foreground/40 transition-colors hover:text-destructive"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  )
}
