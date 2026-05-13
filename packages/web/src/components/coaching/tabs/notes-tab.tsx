import { useEffect, useRef, useState } from "react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClient } from "@/lib/api"
import { Check, Loader2 } from "lucide-react"

const AUTOSAVE_DELAY_MS = 800

export function NotesTab({ detail }: { detail: ClientDetail }) {
  const { updateNotes } = useCoachingClient(detail.client.id)
  const [draft, setDraft] = useState(detail.coachClient.notes ?? "")
  const [savedValue, setSavedValue] = useState(detail.coachClient.notes ?? "")
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (draft === savedValue) {
      setDraft(detail.coachClient.notes ?? "")
      setSavedValue(detail.coachClient.notes ?? "")
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.coachClient.notes])

  useEffect(() => {
    if (draft === savedValue) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      updateNotes.mutate(draft, {
        onSuccess: () => setSavedValue(draft),
      })
    }, AUTOSAVE_DELAY_MS)
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [draft, savedValue, updateNotes])

  const dirty = draft !== savedValue
  const saving = updateNotes.isPending

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Private notes about this client. Only you can see them.
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          {saving ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</> :
            dirty ? "Unsaved changes" :
            <><Check className="h-3.5 w-3.5 text-emerald-400" /> Saved</>}
        </span>
      </div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={12}
        maxLength={5000}
        placeholder="Training history, injury notes, mobility limitations, goals…"
        className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
      />
      <p className="text-[10px] text-muted-foreground">{draft.length}/5000</p>
    </div>
  )
}
