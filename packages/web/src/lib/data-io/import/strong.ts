import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseStrongCSV(
  content: string,
  delimiter = ",",
): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("Strong CSV has no data rows")

  const rawHeaders = rows[0].map((h) => h.trim())
  const headers = rawHeaders.map((h) => h.toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  // Detect weight unit from column header (Strong uses "Weight (kgs)" or "Weight (lbs)")
  const weightHeader = rawHeaders.find((h) => h.toLowerCase().startsWith("weight"))
  const weightUnit = weightHeader && /kg/i.test(weightHeader) ? "kg" : "lbs"

  const dateIdx = col("date")
  const nameIdx = col("workout name")
  const durationIdx = col("duration")
  const exNameIdx = col("exercise name")
  const setOrderIdx = col("set order")
  const weightIdx = headers.findIndex((h) => h.startsWith("weight"))
  const repsIdx = col("reps")
  const workoutNotesIdx = col("workout notes")
  const rpeIdx = col("rpe")

  // Group by workout (date + workout name)
  const workoutMap = new Map<
    string,
    {
      name: string
      date: string
      duration: string
      notes: string
      exercises: Map<
        string,
        {
          name: string
          sets: {
            setNumber: number
            weight: number | null
            reps: number | null
            rpe: number | null
          }[]
        }
      >
    }
  >()

  const exerciseNames = new Set<string>()

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length < 5) continue

    const workoutKey = `${r[dateIdx]}|${r[nameIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[nameIdx] || "Workout",
        date: r[dateIdx] || "",
        duration: durationIdx >= 0 ? r[durationIdx] || "" : "",
        notes: workoutNotesIdx >= 0 ? r[workoutNotesIdx] || "" : "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exNameIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    if (!workout.exercises.has(exName)) {
      workout.exercises.set(exName, { name: exName, sets: [] })
    }

    workout.exercises.get(exName)!.sets.push({
      setNumber:
        parseInt(r[setOrderIdx]) ||
        workout.exercises.get(exName)!.sets.length + 1,
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: rpeIdx >= 0 && r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
    })
  }

  // Build MigrationData
  const exercises: MigrationData["exercises"] = Array.from(
    exerciseNames,
  ).map((name) => ({
    id: crypto.randomUUID(),
    name,
    category: "other",
    primaryMuscles: "[]",
    secondaryMuscles: "[]",
    equipment: "other",
    instructions: "",
    isCustom: true,
    isBodyweight: false,
  }))

  const exerciseIdByName = new Map(exercises.map((e) => [e.name, e.id]))

  const workouts: MigrationData["workouts"] = Array.from(
    workoutMap.values(),
  ).map((w) => {
    let order = 0
    const durationSec = parseDuration(w.duration)

    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: "",
      status: "completed",
      startedAt: w.date || null,
      completedAt: w.date || null,
      durationSec,
      notes: w.notes,
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: null,
        notes: "",
        isWarmup: false,
        restSeconds: null,
        weightUnit,
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: "working",
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: null,
          completed: true,
          isBodyweight: false,
        })),
      })),
    }
  })

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: "",
      name: null,
      settings: {
        unitSystem: "imperial",
        defaultRestSec: 90,
        showRpe: true,
        showRir: false,
        bodyweight: null,
        defaultRepsMin: 8,
        defaultRepsMax: 12,
        defaultSets: 3,
        isCoach: false,
      },
    },
    exercises,
    workouts,
    templates: [],
    personalRecords: [],
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}

/** Parse Strong duration format "1h 23m 45s" or "45m 30s" to seconds */
function parseDuration(duration: string): number | null {
  if (!duration) return null
  let total = 0
  const hours = duration.match(/(\d+)\s*h/i)
  const mins = duration.match(/(\d+)\s*m/i)
  const secs = duration.match(/(\d+)\s*s/i)
  if (hours) total += parseInt(hours[1]) * 3600
  if (mins) total += parseInt(mins[1]) * 60
  if (secs) total += parseInt(secs[1])
  return total > 0 ? total : null
}
