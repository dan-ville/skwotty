import { useNavigate } from "@tanstack/react-router"
import { Play, Loader2, Calendar, Coffee, AlertTriangle, StickyNote } from "lucide-react"
import type { MyCoachResponse } from "@/lib/api/types"
import { useMyCoach } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

const TYPE_ACCENT: Record<string, string> = {
  strength: "from-blue-600/30 to-blue-900/10 border-blue-700/40",
  cardio: "from-emerald-600/30 to-emerald-900/10 border-emerald-700/40",
  mobility: "from-purple-600/30 to-purple-900/10 border-purple-700/40",
  conditioning: "from-orange-600/30 to-orange-900/10 border-orange-700/40",
  other: "from-zinc-600/30 to-zinc-900/10 border-zinc-700/40",
}

const TYPE_BADGE: Record<string, string> = {
  strength: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  cardio: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  mobility: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  conditioning: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  other: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
}

export function TodayHero({ data }: { data: MyCoachResponse }) {
  const { startWorkout } = useMyCoach()
  const { toast } = useToast()
  const navigate = useNavigate()
  const today = data.today

  if (!today) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/50 p-6 text-center">
        <Coffee className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
        <p className="text-sm font-medium text-zinc-200">Rest day</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Nothing planned for today. Recover well.
        </p>
      </div>
    )
  }

  const accent = TYPE_ACCENT[today.workoutType] ?? TYPE_ACCENT.other
  const badge = TYPE_BADGE[today.workoutType] ?? TYPE_BADGE.other

  function handleStart() {
    startWorkout.mutate(today!.id, {
      onSuccess: ({ workout }) => {
        navigate({ to: "/workout/$id/live", params: { id: workout.id } })
      },
      onError: (e) => toast(`Could not start: ${e.message}`, "error"),
    })
  }

  return (
    <div className={`rounded-2xl border bg-gradient-to-br p-6 ${accent}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" /> Today · Week {today.weekNumber}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-zinc-50">{today.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide ${badge}`}>
              {today.workoutType}
            </span>
            <span className="text-xs text-muted-foreground">
              {today.exerciseCount} exercise{today.exerciseCount === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <button
          onClick={handleStart}
          disabled={startWorkout.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-60"
        >
          {startWorkout.isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Play className="h-5 w-5 fill-zinc-900" />
          )}
          Start
        </button>
      </div>

      {today.notes ? (
        <div className="mt-4 rounded-lg border border-amber-700/40 bg-amber-950/30 p-3">
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-amber-300/80">
            <StickyNote className="h-3 w-3" /> Note from coach
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-amber-100">{today.notes}</p>
        </div>
      ) : null}

      {startWorkout.error ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-red-300">
          <AlertTriangle className="h-3 w-3" />
          <span>{startWorkout.error.message}</span>
        </div>
      ) : null}
    </div>
  )
}
