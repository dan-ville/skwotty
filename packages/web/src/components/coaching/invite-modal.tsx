import { useState } from "react"
import { Dialog } from "@/components/ui/dialog"
import { useCoachingInvites } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Copy, Send, Loader2 } from "lucide-react"

export function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { create } = useCoachingInvites()
  const { toast } = useToast()
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")

  function reset() {
    setEmail("")
    setMessage("")
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function submit(copyOnly: boolean) {
    if (!email) {
      toast("Email required", "error")
      return
    }
    create.mutate(
      { email: email.trim(), message: message.trim() },
      {
        onSuccess: async ({ link }) => {
          if (copyOnly) {
            await navigator.clipboard.writeText(link)
            toast("Invite link copied to clipboard", "success")
          } else {
            toast(`Invite sent to ${email}`, "success")
          }
          handleClose()
        },
        onError: (e) => toast(`Could not invite: ${e.message}`, "error"),
      },
    )
  }

  return (
    <Dialog open={open} onClose={handleClose} title="Invite a client">
      <div className="space-y-4">
        <div>
          <label htmlFor="invite-email" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Client email
          </label>
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="them@example.com"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="invite-message" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Welcome note (optional)
          </label>
          <textarea
            id="invite-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Excited to start working together…"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-[10px] text-muted-foreground">{message.length}/500</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-4">
        <button
          onClick={handleClose}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Cancel
        </button>
        <button
          onClick={() => submit(true)}
          disabled={create.isPending || !email}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <Copy className="h-4 w-4" />
          Copy link instead
        </button>
        <button
          onClick={() => submit(false)}
          disabled={create.isPending || !email}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Send invite
        </button>
      </div>
    </Dialog>
  )
}
