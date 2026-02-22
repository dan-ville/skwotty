import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/workout/$id/edit")({
  component: WorkoutEditPage,
})

function WorkoutEditPage() {
  const { id } = Route.useParams()
  return <div>Edit Workout {id} — placeholder</div>
}
