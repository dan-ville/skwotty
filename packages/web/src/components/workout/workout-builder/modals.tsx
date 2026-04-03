
import { Trophy, X, AlertTriangle, Pause } from "lucide-react"
import { formatDuration } from "@/lib/utils"

export function FinishWorkoutModal({
  open,
  timerSeconds,
  completedSets,
  isPending,
  onCancel,
  onConfirm,
}: {
  open: boolean
  timerSeconds: number
  completedSets: number
  isPending: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
            <Trophy className="h-8 w-8 text-success" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Finish Workout?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Duration: {formatDuration(timerSeconds)} · {completedSets} sets
          completed
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onCancel}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-success font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Complete"}
          </button>
        </div>
      </div>
    </div>
  )
}

export function CancelWorkoutModal({
  open,
  isPending,
  onClose,
  onConfirm,
}: {
  open: boolean
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <X className="h-8 w-8 text-destructive" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Cancel Workout?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          This will permanently delete this workout and all logged sets.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Keep Going
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-destructive font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Deleting..." : "Cancel Workout"}
          </button>
        </div>
      </div>
    </div>
  )
}

export function DeleteWorkoutModal({
  open,
  isPending,
  onClose,
  onConfirm,
}: {
  open: boolean
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-sm rounded-2xl bg-card p-6">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="h-8 w-8 text-destructive" />
          </div>
        </div>
        <h2 className="text-center text-lg font-bold">Delete?</h2>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          This will permanently delete this and all its data.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex h-12 flex-1 items-center justify-center rounded-xl bg-destructive font-semibold text-white disabled:opacity-50"
          >
            {isPending ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  )
}

export function RestTimerBanner({
  restSeconds,
  onSkip,
  onAdjust,
}: {
  restSeconds: number
  onSkip: () => void
  onAdjust: (delta: number) => void
}) {
  return (
    <div className="mb-4 rounded-xl bg-blue-500/10 border border-blue-500/20 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Pause className="h-5 w-5 text-blue-500" />
          <div>
            <p className="text-sm font-medium text-blue-500">Rest Timer</p>
            <p className="font-mono text-2xl font-bold">
              {formatDuration(restSeconds)}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          onClick={() => onAdjust(-15)}
          className="flex h-10 flex-1 items-center justify-center rounded-lg border border-blue-500/20 font-mono text-sm font-medium text-blue-500 transition-colors hover:bg-blue-500/10"
        >
          -15
        </button>
        <button
          onClick={() => onAdjust(15)}
          className="flex h-10 flex-1 items-center justify-center rounded-lg border border-blue-500/20 font-mono text-sm font-medium text-blue-500 transition-colors hover:bg-blue-500/10"
        >
          +15
        </button>
        <button
          onClick={onSkip}
          className="flex h-10 flex-1 items-center justify-center rounded-lg bg-blue-500 text-sm font-semibold text-white transition-colors hover:bg-blue-600"
        >
          Skip
        </button>
      </div>
    </div>
  )
}
