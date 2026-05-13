import type { ClientDetail } from "@/lib/api/types"
import { ProgramWorkoutsView } from "../program-workouts/program-workouts-view"

export function ProgramTab({ detail }: { detail: ClientDetail }) {
  return <ProgramWorkoutsView detail={detail} />
}
