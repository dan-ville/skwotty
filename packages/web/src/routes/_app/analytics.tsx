import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/analytics")({
  component: () => <div>Analytics — placeholder</div>,
})
