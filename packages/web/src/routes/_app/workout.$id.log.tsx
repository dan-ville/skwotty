import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/workout/$id/log")({
  component: WorkoutLogPage,
})

function WorkoutLogPage() {
  const { id } = Route.useParams()
  return <div>Log Workout {id} — placeholder</div>
}
