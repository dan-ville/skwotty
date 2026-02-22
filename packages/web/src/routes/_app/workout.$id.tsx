import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { fallback, zodValidator } from "@tanstack/zod-adapter"

const workoutSearchSchema = z.object({
  tab: fallback(z.enum(["summary", "edit"]), "summary").default("summary"),
})

export const Route = createFileRoute("/_app/workout/$id")({
  validateSearch: zodValidator(workoutSearchSchema),
  component: WorkoutPage,
})

function WorkoutPage() {
  const { id } = Route.useParams()
  const { tab } = Route.useSearch()
  return <div>Workout {id} — tab: {tab} — placeholder</div>
}
