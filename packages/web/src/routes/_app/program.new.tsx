import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/program/new")({
  component: () => <div>New Program — placeholder</div>,
})
