import { useNavigate } from "@tanstack/react-router"
import { Mail, Loader2 } from "lucide-react"
import type { Invite } from "@/lib/api/types"
import { useClaimInvite, usePublicInvite } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

export function PendingInviteCard({ invite }: { invite: Invite }) {
  const lookup = usePublicInvite(invite.token)
  const claim = useClaimInvite()
  const { toast } = useToast()
  const navigate = useNavigate()

  function handleAccept() {
    claim.mutate(invite.token, {
      onSuccess: () => {
        toast("Coaching relationship accepted", "success")
        navigate({ to: "/coaching/my-coach" })
      },
      onError: (e) => toast(`Could not accept: ${e.message}`, "error"),
    })
  }

  const coachName = lookup.data?.coach?.name ?? lookup.data?.coach?.email ?? "A coach"

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-start gap-3">
        <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
        <div className="flex-1">
          <p className="font-semibold text-zinc-100">{coachName} wants to coach you</p>
          {invite.message ? (
            <p className="mt-1 line-clamp-2 text-xs italic text-zinc-400">"{invite.message}"</p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          onClick={handleAccept}
          disabled={claim.isPending || lookup.isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {claim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Accept
        </button>
      </div>
    </div>
  )
}
