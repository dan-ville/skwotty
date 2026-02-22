import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/exercises")({
  component: () => <div>Exercises — placeholder</div>,
})
