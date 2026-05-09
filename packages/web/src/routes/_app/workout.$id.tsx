import { createFileRoute, Outlet, useMatches } from "@tanstack/react-router"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

export const Route = createFileRoute("/_app/workout/$id")({
  component: WorkoutPage,
})

function WorkoutPage() {
  const { id } = Route.useParams()
  const matches = useMatches()

  // Check if a child route is active (live, edit, log)
  // Match IDs contain resolved paths, so check if any match extends beyond this route
  const thisRouteId = matches.find((m) => m.id.includes("/_app/workout/$id"))?.id
  const hasChildRoute = matches.some(
    (m) => m.id !== thisRouteId && (
      m.id.endsWith("/live") ||
      m.id.endsWith("/edit") ||
      m.id.endsWith("/log")
    )
  )

  // If a child route is active, render it via Outlet
  if (hasChildRoute) {
    return <Outlet />
  }

  // Otherwise render the completed workout view
  return <WorkoutBuilder mode="completed" workoutId={id} />
}
