import type { ProgramWorkoutListItem } from "@/lib/api/types"

export function BuildTab({ workout, programId: _programId }: { workout: ProgramWorkoutListItem; programId: string }) {
  return (
    <div className="p-4 text-sm text-muted-foreground">Build tab — placeholder ({workout.name})</div>
  )
}
