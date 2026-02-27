import { api } from "@/lib/api"
import { generateCSV } from "../csv"

const HEADERS = [
  "Date",
  "Workout Name",
  "Exercise Name",
  "Equipment",
  "Set Number",
  "Set Type",
  "Weight",
  "Reps",
  "RPE",
  "RIR",
  "Duration (s)",
  "Distance",
  "Weight Unit",
  "Exercise Notes",
  "Workout Notes",
  "Superset Group",
]

export async function exportCSV(delimiter = ","): Promise<string> {
  const workoutsRaw = await api.workouts.list()
  const completedIds = workoutsRaw
    .filter((w) => w.status === "completed")
    .map((w) => w.id)

  const workoutDetails = await Promise.all(
    completedIds.map((id) => api.workouts.getById(id)),
  )

  const rows: (string | number | null)[][] = []

  for (const w of workoutDetails) {
    if (!w) continue
    const date = w.completedAt || w.startedAt || ""

    for (const we of w.exercises) {
      for (const s of we.sets) {
        rows.push([
          date,
          w.name,
          we.exercise.name,
          we.exercise.equipment,
          s.setNumber,
          s.setType,
          s.weight,
          s.reps,
          s.rpe,
          s.rir,
          null, // duration
          null, // distance
          we.weightUnit,
          we.notes || null,
          w.notes || null,
          we.supersetGroup,
        ])
      }
    }
  }

  return generateCSV(HEADERS, rows, delimiter)
}
