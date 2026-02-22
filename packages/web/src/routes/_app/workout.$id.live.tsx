import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/workout/$id/live")({
  component: WorkoutLivePage,
})

function WorkoutLivePage() {
  const { id } = Route.useParams()
  return <div>Live Workout {id} — placeholder</div>
}
