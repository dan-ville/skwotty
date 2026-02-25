import { createFileRoute } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/workout/$id/log")({
  component: WorkoutLogPage,
})

function WorkoutLogPage() {
  const { id } = Route.useParams()
  return <WorkoutBuilder mode="log" workoutId={id} />
}
