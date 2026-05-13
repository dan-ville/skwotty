import { useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { Dialog } from "@/components/ui/dialog"
import { useProgramWorkouts } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Loader2 } from "lucide-react"

const WORKOUT_TYPES = ["strength", "cardio", "mobility", "conditioning", "other"] as const
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function AddProgramWorkoutModal({
  open,
  onClose,
  programId,
  defaultWeek,
  maxWeek,
}: {
  open: boolean
  onClose: () => void
  programId: string
  defaultWeek: number
  maxWeek: number
}) {
  const { create } = useProgramWorkouts(programId)
  const { toast } = useToast()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [weekNumber, setWeekNumber] = useState(defaultWeek)
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [workoutType, setWorkoutType] = useState<string>("strength")

  function reset() {
    setName("")
    setWeekNumber(defaultWeek)
    setDayOfWeek(1)
    setWorkoutType("strength")
  }

  function handleClose() {
    reset()
    onClose()
  }

  function submit(thenEditExercises: boolean) {
    if (!name.trim()) {
      toast("Name required", "error")
      return
    }
    create.mutate(
      { name: name.trim(), weekNumber, dayOfWeek, workoutType },
      {
        onSuccess: ({ programWorkout }) => {
          toast(`Added: ${programWorkout.name}`, "success")
          handleClose()
          if (thenEditExercises && programWorkout.sourceWorkoutId) {
            navigate({ to: "/templates/$id/edit", params: { id: programWorkout.sourceWorkoutId } })
          }
        },
        onError: (e) => toast(`Could not add: ${e.message}`, "error"),
      },
    )
  }

  return (
    <Dialog open={open} onClose={handleClose} title="Add program workout">
      <div className="space-y-4">
        <div>
          <label htmlFor="pw-name" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Workout name
          </label>
          <input
            id="pw-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Upper A"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="pw-week" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Week
            </label>
            <input
              id="pw-week"
              type="number"
              min={1}
              max={52}
              value={weekNumber}
              onChange={(e) => setWeekNumber(Math.max(1, Math.min(52, parseInt(e.target.value) || 1)))}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">Program currently has {maxWeek} weeks</p>
          </div>
          <div>
            <label htmlFor="pw-day" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Day
            </label>
            <select
              id="pw-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(parseInt(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="pw-type" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Workout type
          </label>
          <select
            id="pw-type"
            value={workoutType}
            onChange={(e) => setWorkoutType(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-primary focus:outline-none"
          >
            {WORKOUT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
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
          onClick={() => submit(false)}
          disabled={create.isPending || !name.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          Create blank
        </button>
        <button
          onClick={() => submit(true)}
          disabled={create.isPending || !name.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create &amp; add exercises
        </button>
      </div>
    </Dialog>
  )
}
