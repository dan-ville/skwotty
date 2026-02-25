import { createFileRoute } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/templates/new")({
  component: NewTemplatePage,
})

function NewTemplatePage() {
  return <WorkoutBuilder mode="template" />
}
