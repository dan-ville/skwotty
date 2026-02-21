"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type WorkoutExerciseData } from "@/lib/api"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

export function MobileSettingsDrawer({
  open,
  onClose,
  exercise,
  workoutId,
}: {
  open: boolean
  onClose: () => void
  exercise: WorkoutExerciseData
  workoutId: string
}) {
  const { toast } = useToast()
  const { updateExerciseSettings } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })

  const totalRest = exercise.restSeconds ?? 0
  const [restMin, setRestMin] = useState(Math.floor(totalRest / 60))
  const [restSec, setRestSec] = useState(totalRest % 60)
  const [notes, setNotes] = useState(exercise.notes ?? "")

  const saveRest = (min: number, sec: number) => {
    const total = min * 60 + sec
    const parsed = total === 0 ? null : total
    if (parsed !== exercise.restSeconds) {
      updateExerciseSettings.mutate({
        exerciseEntryId: exercise.id,
        data: { restSeconds: parsed },
      })
    }
  }

  const saveNotes = () => {
    if (notes !== (exercise.notes ?? "")) {
      updateExerciseSettings.mutate({
        exerciseEntryId: exercise.id,
        data: { notes },
      })
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Exercise Settings</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-muted-foreground w-12">
              Rest
            </label>
            <input
              type="number"
              value={restMin}
              onChange={(e) =>
                setRestMin(Math.max(0, Math.min(99, parseInt(e.target.value) || 0)))
              }
              onBlur={() => saveRest(restMin, restSec)}
              min={0}
              max={99}
              className="h-10 w-14 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
            />
            <span className="text-sm text-muted-foreground">m</span>
            <input
              type="number"
              value={restSec}
              onChange={(e) =>
                setRestSec(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))
              }
              onBlur={() => saveRest(restMin, restSec)}
              min={0}
              max={59}
              step={5}
              className="h-10 w-14 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
            />
            <span className="text-sm text-muted-foreground">s</span>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-muted-foreground w-12">
              Unit
            </label>
            <div className="flex rounded-lg border border-border overflow-hidden">
              {(["lbs", "kg"] as const).map((unit) => (
                <button
                  key={unit}
                  onClick={() => {
                    if (unit !== exercise.weightUnit)
                      updateExerciseSettings.mutate({
                        exerciseEntryId: exercise.id,
                        data: { weightUnit: unit },
                      })
                  }}
                  className={cn(
                    "px-4 py-2 text-sm font-medium transition-colors",
                    exercise.weightUnit === unit
                      ? "bg-primary text-white"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1.5">
              Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveNotes}
              placeholder="Optional notes..."
              maxLength={250}
              rows={2}
              className="w-full resize-none rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
