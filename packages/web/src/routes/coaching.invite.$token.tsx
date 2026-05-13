import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Dumbbell, Loader2, AlertTriangle } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { usePublicInvite, useClaimInvite } from "@/lib/api"
import { useEffect, useState } from "react"

export const Route = createFileRoute("/coaching/invite/$token")({
  component: InviteLandingPage,
})

function InviteLandingPage() {
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const lookup = usePublicInvite(token)
  const claim = useClaimInvite()
  const [error, setError] = useState<string | null>(null)

  // Auto-claim on return from sign-in if a flag was set
  useEffect(() => {
    if (!isAuthenticated) return
    const pending = sessionStorage.getItem("pending_invite_claim")
    if (pending === token) {
      sessionStorage.removeItem("pending_invite_claim")
      claim.mutate(token, {
        onSuccess: () => navigate({ to: "/dashboard" }),
        onError: (e) => setError(e.message),
      })
    }
  }, [isAuthenticated, token, claim, navigate])

  function handleAccept() {
    if (!isAuthenticated) {
      sessionStorage.setItem("pending_invite_claim", token)
      navigate({ to: "/" })
      return
    }
    claim.mutate(token, {
      onSuccess: () => navigate({ to: "/dashboard" }),
      onError: (e) => setError(e.message),
    })
  }

  function handleDecline() {
    navigate({ to: "/" })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Dumbbell className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">Skwotty</span>
        </div>

        {lookup.isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : lookup.error ? (
          <InviteError message={lookup.error.message} />
        ) : lookup.data ? (
          <>
            <p className="text-sm text-muted-foreground">You've been invited:</p>
            <h1 className="mt-1 text-xl font-semibold text-zinc-100">
              {lookup.data.coach.name ?? lookup.data.coach.email} wants to coach you
            </h1>
            {lookup.data.invite.message ? (
              <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Welcome note</p>
                <p className="mt-1 text-sm text-zinc-200 whitespace-pre-wrap">
                  {lookup.data.invite.message}
                </p>
              </div>
            ) : null}
            {error ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
                <AlertTriangle className="h-4 w-4 mt-0.5" />
                <span>{error}</span>
              </div>
            ) : null}
            <div className="mt-6 flex gap-2">
              <button
                onClick={handleDecline}
                disabled={claim.isPending}
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
              >
                Decline
              </button>
              <button
                onClick={handleAccept}
                disabled={claim.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {claim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Accept
              </button>
            </div>
            {!isAuthenticated ? (
              <p className="mt-3 text-center text-xs text-muted-foreground">
                You'll be asked to sign in first. We'll bring you back here to confirm.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}

function InviteError({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" /> Invite unavailable
      </div>
      <p className="mt-1 text-red-300/80">{message}</p>
    </div>
  )
}
