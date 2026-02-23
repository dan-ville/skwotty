import { v4 as uuid } from "uuid"

export { type WorkoutBuilderFormData } from "@/lib/validators"

export function makeDefaultSets(count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    uid: uuid(),
    setNumber: i + 1,
    setType: "working" as const,
    weight: null as number | null,
    reps: null as number | null,
    rpe: null as number | null,
  }))
}
