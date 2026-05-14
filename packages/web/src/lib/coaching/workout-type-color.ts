export type WorkoutTypeColor = {
  bar: string    // left-bar accent (used by day-card)
  badge: string  // pill/badge styling
  label: string  // display label
}

const COLORS: Record<string, WorkoutTypeColor> = {
  strength: {
    bar: "bg-blue-500",
    badge: "border-blue-500/40 bg-blue-500/10 text-blue-300",
    label: "Strength",
  },
  cardio: {
    bar: "bg-emerald-500",
    badge: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    label: "Cardio",
  },
  mobility: {
    bar: "bg-purple-500",
    badge: "border-purple-500/40 bg-purple-500/10 text-purple-300",
    label: "Mobility",
  },
  conditioning: {
    bar: "bg-orange-500",
    badge: "border-orange-500/40 bg-orange-500/10 text-orange-300",
    label: "Conditioning",
  },
  other: {
    bar: "bg-zinc-500",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    label: "Other",
  },
}

export function workoutTypeColor(type: string): WorkoutTypeColor {
  return COLORS[type] ?? COLORS.other
}
