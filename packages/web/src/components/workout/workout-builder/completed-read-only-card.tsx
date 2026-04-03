
import { cn, formatWeight, getRpeColor } from "@/lib/utils"
import type { WorkoutExerciseData } from "@/lib/api"

export function ReadOnlyExerciseCard({ exercise }: { exercise: WorkoutExerciseData }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 overflow-hidden">
      <h3 className="font-semibold">{exercise.exercise.name}</h3>
      <p className="text-xs text-muted-foreground capitalize">
        {exercise.exercise.equipment}
      </p>
      <div className="mt-3">
        <div className="grid grid-cols-[2.5rem_1fr_3rem_3rem] gap-2 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
          <span>Set</span>
          <span>Weight</span>
          <span>Reps</span>
          <span>RPE</span>
        </div>
        {exercise.sets
          .filter((s) => s.completed)
          .map((set) => (
            <div
              key={set.id}
              className="grid grid-cols-[2.5rem_1fr_3rem_3rem] gap-2 border-b border-border/50 py-2 text-sm"
            >
              <span className="text-muted-foreground">
                {set.setType === "warmup" ? "W" : set.setNumber}
              </span>
              <span className="font-mono font-medium truncate">
                {set.weight ? formatWeight(set.weight) : "BW"}
              </span>
              <span className="font-mono">{set.reps}</span>
              <span
                className={cn(
                  "font-mono",
                  set.rpe ? getRpeColor(set.rpe) : "text-muted-foreground",
                )}
              >
                {set.rpe ? `@${set.rpe}` : "—"}
              </span>
            </div>
          ))}
      </div>
      {exercise.notes && (
        <p className="mt-2 text-sm text-muted-foreground italic">
          {exercise.notes}
        </p>
      )}
    </div>
  )
}
