import { workoutTypeColor } from "@/lib/coaching/workout-type-color"

export function WorkoutTypeBadge({ type, className = "" }: { type: string; className?: string }) {
  const c = workoutTypeColor(type)
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${c.badge} ${className}`}
    >
      {c.label}
    </span>
  )
}
