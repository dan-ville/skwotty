import { createFileRoute, useNavigate, Outlet, useMatches } from "@tanstack/react-router"
import { z } from "zod"
import { fallback, zodValidator } from "@tanstack/zod-adapter"
import { useEffect } from "react"
import { WorkoutBuilder } from "../../components/workout/workout-builder"

const workoutSearchSchema = z.object({
  edit: fallback(z.boolean(), false).default(false),
})

export const Route = createFileRoute("/_app/workout/$id")({
  validateSearch: zodValidator(workoutSearchSchema),
  component: WorkoutPage,
})

function WorkoutPage() {
  const { id } = Route.useParams()
  const { edit } = Route.useSearch()
  const navigate = useNavigate()
  const matches = useMatches()

  useEffect(() => {
    if (edit) {
      navigate({ to: "/workout/$id/edit", params: { id }, replace: true })
    }
  }, [edit, id, navigate])

  if (edit) return null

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
