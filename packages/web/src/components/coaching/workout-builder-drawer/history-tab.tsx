import type { ProgramWorkoutListItem } from "@/lib/api/types"

export function HistoryTab({ workout }: { workout: ProgramWorkoutListItem }) {
  return (
    <div className="p-4 text-sm text-muted-foreground">History tab — placeholder ({workout.name})</div>
  )
}
