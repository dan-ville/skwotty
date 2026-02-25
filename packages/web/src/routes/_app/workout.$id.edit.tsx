import { createFileRoute } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/workout/$id/edit")({
  component: WorkoutEditPage,
})

function WorkoutEditPage() {
  const { id } = Route.useParams()
  return <WorkoutBuilder mode="planned" workoutId={id} />
}
