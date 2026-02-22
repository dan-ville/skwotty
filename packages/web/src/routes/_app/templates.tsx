import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/templates")({
  component: () => <div>Templates — placeholder</div>,
})
