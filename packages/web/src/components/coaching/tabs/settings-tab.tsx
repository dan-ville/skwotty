import { useState } from "react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClients } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Pause, Play, X, AlertTriangle } from "lucide-react"

export function SettingsTab({ detail }: { detail: ClientDetail }) {
  const { pause, resume, end } = useCoachingClients()
  const { toast } = useToast()
  const [acting, setActing] = useState(false)
  const { client, coachClient } = detail

  function handlePause() {
    setActing(true)
    pause.mutate(client.id, {
      onSuccess: () => toast("Coaching paused", "success"),
      onError: (e) => toast(`Could not pause: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleResume() {
    setActing(true)
    resume.mutate(client.id, {
      onSuccess: () => toast("Coaching resumed", "success"),
      onError: (e) => toast(`Could not resume: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleEnd() {
    if (!confirm(`End coaching with ${client.name ?? client.email}? This archives their program and cannot be undone from this UI.`)) return
    setActing(true)
    end.mutate(client.id, {
      onSuccess: () => toast("Coaching ended", "success"),
      onError: (e) => toast(`Could not end: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <h3 className="text-sm font-semibold text-zinc-100">Coaching status</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Current status: <span className="font-medium text-zinc-200">{coachClient.status}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {coachClient.status === "active" ? (
            <button
              onClick={handlePause}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
            >
              <Pause className="h-4 w-4" /> Pause coaching
            </button>
          ) : null}
          {coachClient.status === "paused" ? (
            <button
              onClick={handleResume}
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-900/30 px-3 py-2 text-sm font-medium text-emerald-200 transition-colors hover:bg-emerald-900/50 disabled:opacity-50"
            >
              <Play className="h-4 w-4" /> Resume coaching
            </button>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-red-900/40 bg-red-950/20 p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-red-300">
          <AlertTriangle className="h-4 w-4" />
          End coaching relationship
        </h3>
        <p className="mt-1 text-xs text-red-300/70">
          Sets the relationship to ended and archives their program. Their historical workouts stay intact.
        </p>
        <button
          onClick={handleEnd}
          disabled={acting || coachClient.status === "ended"}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-950/60 disabled:opacity-50"
        >
          <X className="h-4 w-4" /> End coaching
        </button>
      </section>
    </div>
  )
}
