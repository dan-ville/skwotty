
import { Pause } from "lucide-react"
import { formatDuration } from "@/lib/utils"

export function StickyRestTimer({
  restSeconds,
  onSkip,
  onAdjust,
}: {
  restSeconds: number
  onSkip: () => void
  onAdjust: (delta: number) => void
}) {
  return (
    <div className="bg-card border-t border-blue-500/20 px-4 py-2.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Pause className="h-4 w-4 text-blue-500" />
          <span className="text-sm font-medium text-blue-500">Rest</span>
        </div>
        <span className="font-mono text-2xl font-bold">
          {formatDuration(restSeconds)}
        </span>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => onAdjust(-15)}
          className="flex h-9 flex-1 items-center justify-center rounded-lg border border-blue-500/20 font-mono text-sm font-medium text-blue-500"
        >
          -15
        </button>
        <button
          onClick={() => onAdjust(15)}
          className="flex h-9 flex-1 items-center justify-center rounded-lg border border-blue-500/20 font-mono text-sm font-medium text-blue-500"
        >
          +15
        </button>
        <button
          onClick={onSkip}
          className="flex h-9 flex-1 items-center justify-center rounded-lg bg-blue-500 text-sm font-semibold text-white"
        >
          Skip
        </button>
      </div>
    </div>
  )
}
