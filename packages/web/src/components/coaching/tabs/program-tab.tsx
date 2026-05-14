import type { ClientDetail } from "@/lib/api/types"
import { ProgramCalendar } from "../program-calendar"

export function ProgramTab({
  detail,
  selectedWorkoutId,
  onSelectWorkout,
}: {
  detail: ClientDetail
  selectedWorkoutId: string | null
  onSelectWorkout: (id: string | null) => void
}) {
  return (
    <ProgramCalendar
      detail={detail}
      selectedWorkoutId={selectedWorkoutId}
      onSelectWorkout={onSelectWorkout}
    />
  )
}
