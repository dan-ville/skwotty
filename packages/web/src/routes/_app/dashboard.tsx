import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/dashboard")({
  component: () => <div>Dashboard — placeholder</div>,
})
