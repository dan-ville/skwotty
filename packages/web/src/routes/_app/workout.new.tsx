import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/workout/new")({
  component: () => <div>New Workout — placeholder</div>,
})
