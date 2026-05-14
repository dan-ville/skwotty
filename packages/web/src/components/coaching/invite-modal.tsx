import { useState } from "react"
import { Dialog } from "@/components/ui/dialog"
import { useCoachingInvites } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Copy, Check, Loader2, Send } from "lucide-react"

export function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { create } = useCoachingInvites()
  const { toast } = useToast()
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [createdLink, setCreatedLink] = useState<string | null>(null)
  const [createdEmail, setCreatedEmail] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  function reset() {
    setEmail("")
    setMessage("")
    setCreatedLink(null)
    setCreatedEmail(null)
    setCopied(false)
  }

  function handleClose() {
    reset()
    onClose()
  }

  function submit() {
    if (!email) {
      toast("Email required", "error")
      return
    }
    create.mutate(
      { email: email.trim(), message: message.trim() },
      {
        onSuccess: ({ link }) => {
          setCreatedLink(link)
          setCreatedEmail(email.trim())
        },
        onError: (e) => toast(`Could not invite: ${e.message}`, "error"),
      },
    )
  }

  async function handleCopy() {
    if (!createdLink) return
    await navigator.clipboard.writeText(createdLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  // Step 2: success view with the link
  if (createdLink) {
    return (
      <Dialog open={open} onClose={handleClose} title="Invite ready">
        <div className="space-y-4">
          <p className="text-sm text-zinc-200">
            Invite created for <span className="font-medium text-zinc-100">{createdEmail}</span>.
            Share the link below — send it via email, text, or any channel you use with them.
          </p>

          <div className="rounded-lg border border-zinc-700 bg-zinc-950 p-3">
            <p className="break-all font-mono text-xs text-zinc-300">{createdLink}</p>
          </div>

          <button
            onClick={handleCopy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy invite link"}
          </button>

          <p className="text-[11px] text-muted-foreground">
            Email delivery is not configured yet — once you set up a sender domain in Resend, "Send invite" will email
            this link automatically. For now, you can also resend or cancel from the pending invite card on the roster.
          </p>
        </div>

        <div className="mt-5 flex justify-end border-t border-zinc-800 pt-4">
          <button
            onClick={handleClose}
            className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-700"
          >
            Done
          </button>
        </div>
      </Dialog>
    )
  }

  // Step 1: form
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
          onClick={submit}
          disabled={create.isPending || !email}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Create invite
        </button>
      </div>
    </Dialog>
  )
}
