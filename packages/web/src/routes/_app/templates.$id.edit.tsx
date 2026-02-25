import { createFileRoute } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/templates/$id/edit")({
  component: TemplateEditPage,
})

function TemplateEditPage() {
  const { id } = Route.useParams()
  return <WorkoutBuilder mode="template" workoutId={id} />
}
