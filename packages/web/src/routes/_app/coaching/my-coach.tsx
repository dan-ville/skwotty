import { createFileRoute, Link } from "@tanstack/react-router"
import { Users } from "lucide-react"
import { useMyCoach, useCoachingInvites } from "@/lib/api"
import { CoachHeader } from "@/components/coaching/client-side/coach-header"
import { TodayHero } from "@/components/coaching/client-side/today-hero"
import { WeekStrip } from "@/components/coaching/client-side/week-strip"
import { RecentActivityList } from "@/components/coaching/client-side/recent-activity-list"
import { PendingInviteCard } from "@/components/coaching/client-side/pending-invite-card"

export const Route = createFileRoute("/_app/coaching/my-coach")({
  component: MyCoachPage,
})

function MyCoachPage() {
  const myCoach = useMyCoach()
  const { received } = useCoachingInvites()

  if (myCoach.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  const pendingInvites = received.filter((i) => i.claimedAt == null && new Date(i.expiresAt) > new Date())

  if (!myCoach.data && pendingInvites.length > 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4 md:p-6">
        <h1 className="text-2xl font-bold">Coaching invites</h1>
        <p className="text-sm text-muted-foreground">You've been invited to be coached.</p>
        <div className="space-y-3">
          {pendingInvites.map((inv) => (
            <PendingInviteCard key={inv.id} invite={inv} />
          ))}
        </div>
      </div>
    )
  }

  if (!myCoach.data) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
        <h1 className="text-xl font-semibold">No coach yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Have a coach? They'll send you an invite link — open it to accept.
        </p>
        <Link
          to="/dashboard"
          className="mt-4 inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
        >
          Back to dashboard
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
      <CoachHeader coach={myCoach.data.coach} />
      <TodayHero data={myCoach.data} />
      <WeekStrip data={myCoach.data} />
      <RecentActivityList items={myCoach.data.recentActivity} />
    </div>
  )
}
