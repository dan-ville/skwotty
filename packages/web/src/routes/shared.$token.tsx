import { useState } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import {
  Clock,
  Dumbbell,
  Weight,
  ArrowLeft,
  Download,
  ExternalLink,
} from "lucide-react"
import { formatDuration, calculateVolume } from "@/lib/utils"
import { StatCard } from "@/components/ui/stat-card"
import { useToast } from "@/components/ui/toast"
import { api } from "@/lib/api"

export const Route = createFileRoute("/shared/$token")({
  component: SharedWorkoutPage,
})

function SharedWorkoutPage() {
  const { token } = Route.useParams()
  const { toast } = useToast()
  const [saving, setSaving] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ["shared-workout", token],
    queryFn: async () => {
      // Try to get sync server URL from localStorage or env
      const syncUrl =
        localStorage.getItem("sync-server-url") ||
        (import.meta as any).env?.VITE_SYNC_SERVER_URL ||
        ""
      if (!syncUrl) throw new Error("Sync server not configured")
      const res = await fetch(`${syncUrl}/share/${token}`)
      if (!res.ok) throw new Error("Workout not found or expired")
      return res.json()
    },
  })

  const workout = data?.workoutData

  async function saveToLocal() {
    if (!workout) return
    setSaving(true)
    try {
      await api.workouts.create({
        name: workout.name ?? "Shared Workout",
        description: workout.description ?? "",
        status: "planned",
        exercises: workout.exercises?.map((ex: any, i: number) => ({
          exerciseId: ex.exercise?.id ?? ex.exerciseId,
          order: i,
          restSeconds: ex.restSeconds,
          supersetGroup: ex.supersetGroup,
          notes: ex.notes ?? "",
          sets: ex.sets?.map((s: any, si: number) => ({
            setNumber: si + 1,
            setType: s.setType ?? "working",
            weight: s.weight,
            reps: s.reps,
            rpe: s.rpe,
          })) ?? [],
        })) ?? [],
      })
      toast("Workout saved to your library!", "success")
    } catch {
      toast("Failed to save workout", "error")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (error || !workout) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4">
        <Dumbbell className="h-12 w-12 text-muted-foreground/30" />
        <h1 className="text-xl font-bold">Workout Not Found</h1>
        <p className="text-sm text-muted-foreground">
          This link may have expired or is invalid.
        </p>
        <Link
          to="/dashboard"
          className="mt-2 flex items-center gap-2 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Go to Dashboard
        </Link>
      </div>
    )
  }

  const exercises = workout.exercises ?? []
  const totalVolume = exercises.reduce(
    (t: number, ex: any) =>
      t + (ex.sets ?? []).reduce((st: number, s: any) => {
        if (!s.weight || !s.reps) return st
        return st + s.weight * s.reps
      }, 0),
    0,
  )
  const totalSets = exercises.reduce(
    (t: number, ex: any) => t + (ex.sets?.length ?? 0),
    0,
  )

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl p-4 md:p-6">
        {/* Header */}
        <div className="mb-6">
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-primary">
            Shared Workout
          </p>
          <h1 className="text-2xl font-bold">{workout.name ?? "Workout"}</h1>
          {workout.description && (
            <p className="mt-1 text-sm text-muted-foreground">
              {workout.description}
            </p>
          )}
          {workout.startedAt && (
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(workout.startedAt).toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          )}
        </div>

        {/* Stats */}
        <div className="mb-6 grid grid-cols-3 gap-3">
          <StatCard
            icon={<Clock className="h-5 w-5 text-blue-500" />}
            value={
              workout.durationSec
                ? formatDuration(workout.durationSec)
                : "—"
            }
            label="Duration"
          />
          <StatCard
            icon={<Weight className="h-5 w-5 text-green-500" />}
            value={
              totalVolume > 0
                ? `${(totalVolume / 1000).toFixed(1)}k`
                : "—"
            }
            label="Volume (lbs)"
          />
          <StatCard
            icon={<Dumbbell className="h-5 w-5 text-purple-500" />}
            value={String(totalSets)}
            label="Sets"
          />
        </div>

        {/* Exercises */}
        <div className="space-y-4">
          {exercises.map((ex: any, i: number) => (
            <div
              key={i}
              className="rounded-xl border border-border bg-card p-4"
            >
              <h3 className="font-semibold">
                {ex.exercise?.name ?? ex.exerciseName ?? "Exercise"}
              </h3>
              <p className="text-xs text-muted-foreground capitalize">
                {ex.exercise?.equipment ?? ex.equipment ?? ""}
              </p>
              {ex.notes && (
                <p className="mt-1 text-sm italic text-muted-foreground">
                  {ex.notes}
                </p>
              )}

              {ex.sets && ex.sets.length > 0 && (
                <table className="mt-3 w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="pb-1 text-center font-medium">Set</th>
                      <th className="pb-1 text-center font-medium">Weight</th>
                      <th className="pb-1 text-center font-medium">Reps</th>
                      <th className="pb-1 text-center font-medium">RPE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ex.sets.map((set: any, si: number) => (
                      <tr key={si}>
                        <td className="py-0.5 text-center font-mono text-muted-foreground">
                          {si + 1}
                        </td>
                        <td className="py-0.5 text-center font-mono">
                          {set.weight ?? "—"}
                        </td>
                        <td className="py-0.5 text-center font-mono">
                          {set.reps ?? "—"}
                        </td>
                        <td className="py-0.5 text-center font-mono text-muted-foreground">
                          {set.rpe ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-6 flex gap-3">
          <button
            onClick={saveToLocal}
            disabled={saving}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            <Download className="h-5 w-5" />
            {saving ? "Saving..." : "Save to My Workouts"}
          </button>
          <Link
            to="/dashboard"
            className="flex h-12 items-center gap-2 rounded-xl border border-border px-4 font-medium text-muted-foreground transition-colors hover:bg-secondary"
          >
            <ExternalLink className="h-5 w-5" />
            Open App
          </Link>
        </div>
      </div>
    </div>
  )
}
