"use client"

import { cn, formatWeight, getRpeColor } from "@/lib/utils"
import type { WorkoutExerciseData } from "@/lib/api"

export function ReadOnlyExerciseCard({ exercise }: { exercise: WorkoutExerciseData }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="font-semibold">{exercise.exercise.name}</h3>
      <p className="text-xs text-muted-foreground capitalize">
        {exercise.exercise.equipment}
      </p>
      <div className="mt-3">
        <div className="flex gap-4 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
          <span className="w-10">Set</span>
          <span className="w-20">Weight</span>
          <span className="w-12">Reps</span>
          <span className="w-12">RPE</span>
        </div>
        {exercise.sets
          .filter((s) => s.completed)
          .map((set) => (
            <div
              key={set.id}
              className="flex gap-4 border-b border-border/50 py-2 text-sm"
            >
              <span className="w-10 text-muted-foreground">
                {set.setType === "warmup" ? "W" : set.setNumber}
              </span>
              <span className="w-20 font-mono font-medium">
                {set.weight ? formatWeight(set.weight) : "BW"}
              </span>
              <span className="w-12 font-mono">{set.reps}</span>
              <span
                className={cn(
                  "w-12 font-mono",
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
