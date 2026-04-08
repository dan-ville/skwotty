
import { useState } from "react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type WorkoutExerciseData } from "@/lib/api"
import { Switch } from "@/components/ui/switch"
import { NotesTextarea } from "@/components/ui/notes-textarea"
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

  const [notes, setNotes] = useState(exercise.notes ?? "")
  const totalRest = exercise.restSeconds ?? 0
  const [restMin, setRestMin] = useState(Math.floor(totalRest / 60))
  const [restSec, setRestSec] = useState(totalRest % 60)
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

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader>
          <SheetTitle>Exercise Settings</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 p-4">
          <div>
            <label className="text-sm font-medium text-muted-foreground mb-1.5 block">
              Notes
            </label>
            <NotesTextarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              variant="panel"
              rows={3}
              onBlur={() => {
                if (notes !== (exercise.notes ?? "")) {
                  updateExerciseSettings.mutate({
                    exerciseEntryId: exercise.id,
                    data: { notes },
                  })
                }
              }}
            />
          </div>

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

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground cursor-pointer">
              <Switch
                checked={exercise.isBodyweight}
                onCheckedChange={(checked) =>
                  updateExerciseSettings.mutate({
                    exerciseEntryId: exercise.id,
                    data: { isBodyweight: !!checked },
                  })
                }
              />
              Bodyweight
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground cursor-pointer">
              <Switch
                checked={exercise.trackDuration}
                onCheckedChange={(checked) =>
                  updateExerciseSettings.mutate({
                    exerciseEntryId: exercise.id,
                    data: { trackDuration: !!checked },
                  })
                }
              />
              Duration
            </label>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
