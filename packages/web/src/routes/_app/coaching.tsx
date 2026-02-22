import { createFileRoute, Outlet } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/coaching")({
  component: CoachingLayout,
})

function CoachingLayout() {
  return <Outlet />
}
