import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/templates/new")({
  component: () => <div>New Template — placeholder</div>,
})
