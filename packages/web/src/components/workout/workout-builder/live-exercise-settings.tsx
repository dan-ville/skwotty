
import { useState } from "react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, type WorkoutExerciseData } from "@/lib/api"
import { Switch } from "@/components/ui/switch"
import { NotesTextarea } from "@/components/ui/notes-textarea"

export function LiveExerciseSettingsPanel({
  exercise,
  workoutId,
}: {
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
    <div className="border-t border-border bg-secondary/30 px-4 py-3 mx-4 mb-2 rounded-lg space-y-3">
      <NotesTextarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        variant="panel"
        onBlur={() => {
          if (notes !== (exercise.notes ?? "")) {
            updateExerciseSettings.mutate({
              exerciseEntryId: exercise.id,
              data: { notes },
            })
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Rest
          </label>
          <input
            type="number"
            value={restMin}
            onChange={(e) =>
              setRestMin(
                Math.max(0, Math.min(99, parseInt(e.target.value) || 0)),
              )
            }
            onBlur={() => saveRest(restMin, restSec)}
            min={0}
            max={99}
            className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">m</span>
          <input
            type="number"
            value={restSec}
            onChange={(e) =>
              setRestSec(
                Math.max(0, Math.min(59, parseInt(e.target.value) || 0)),
              )
            }
            onBlur={() => saveRest(restMin, restSec)}
            min={0}
            max={59}
            step={5}
            className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">s</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">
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
                  "px-3 py-1.5 text-xs font-medium transition-colors",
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
        <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground cursor-pointer">
          <Switch
            size="sm"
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
        <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground cursor-pointer">
          <Switch
            size="sm"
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
  )
}
