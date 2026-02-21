"use client"

import { Pause } from "lucide-react"
import { formatDuration } from "@/lib/utils"

export function StickyRestTimer({
  restSeconds,
  onSkip,
}: {
  restSeconds: number
  onSkip: () => void
}) {
  return (
    <div className="flex items-center justify-between bg-card border-t border-blue-500/20 px-4 py-2.5">
      <div className="flex items-center gap-2">
        <Pause className="h-4 w-4 text-blue-500" />
        <span className="text-sm font-medium text-blue-500">Rest</span>
        <span className="font-mono text-lg font-bold">
          {formatDuration(restSeconds)}
        </span>
      </div>
      <button
        onClick={onSkip}
        className="rounded-lg bg-blue-500/20 px-3 py-1.5 text-sm font-medium text-blue-500"
      >
        Skip
      </button>
    </div>
  )
}
