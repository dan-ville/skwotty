import { createFileRoute } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/workout/$id/live")({
  component: WorkoutLivePage,
})

function WorkoutLivePage() {
  const { id } = Route.useParams()
  return <WorkoutBuilder mode="live" workoutId={id} />
}
