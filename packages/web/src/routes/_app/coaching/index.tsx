import { createFileRoute, Navigate } from "@tanstack/react-router"
import { useCoachingRoles } from "@/lib/api"

export const Route = createFileRoute("/_app/coaching/")({
  component: CoachingIndex,
})

function CoachingIndex() {
  const { isCoach, isClient, loading } = useCoachingRoles()

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (isCoach) return <Navigate to="/coaching/clients" />
  if (isClient) return <Navigate to="/coaching/my-coach" />

  return (
    <div className="mx-auto max-w-xl p-6 text-center">
      <h1 className="text-xl font-semibold">Coaching</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        You don't have an active coaching relationship yet.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        If a coach invited you, open the link they sent you to accept.
      </p>
    </div>
  )
}
