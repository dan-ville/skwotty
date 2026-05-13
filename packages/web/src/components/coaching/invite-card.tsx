import { useState } from "react"
import { Copy, RotateCw, X, Check } from "lucide-react"
import type { Invite } from "@/lib/api/types"
import { useCoachingInvites } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { RelativeTime } from "./shared/relative-time"

function inviteLink(token: string): string {
  return `${window.location.origin}/coaching/invite/${token}`
}

export function InviteCard({ invite }: { invite: Invite }) {
  const { cancel, resend } = useCoachingInvites()
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    await navigator.clipboard.writeText(inviteLink(invite.token))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-amber-300/80">Pending invite</p>
          <p className="mt-0.5 font-semibold text-zinc-100">{invite.email}</p>
          <p className="text-xs text-muted-foreground">
            Sent <RelativeTime value={invite.createdAt} /> · expires <RelativeTime value={invite.expiresAt} />
          </p>
          {invite.message ? (
            <p className="mt-2 line-clamp-2 text-xs text-zinc-400 italic">"{invite.message}"</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          onClick={() => {
            resend.mutate(invite.id, {
              onSuccess: () => toast(`Invite resent to ${invite.email}`, "success"),
              onError: (e) => toast(`Could not resend: ${e.message}`, "error"),
            })
          }}
          disabled={resend.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <RotateCw className="h-3.5 w-3.5" />
          Resend
        </button>
        <button
          onClick={() => {
            if (!confirm(`Cancel invite to ${invite.email}?`)) return
            cancel.mutate(invite.id, {
              onSuccess: () => toast("Invite cancelled", "success"),
              onError: (e) => toast(`Could not cancel: ${e.message}`, "error"),
            })
          }}
          disabled={cancel.isPending}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-950/60 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
      </div>
    </div>
  )
}
