import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseSkwottyCSV(
  content: string,
  delimiter = ",",
): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("CSV has no data rows")

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const dateIdx = col("date")
  const workoutIdx = col("workout name")
  const exNameIdx = col("exercise name")
  const equipIdx = col("equipment")
  const setNumIdx = col("set number")
  const setTypeIdx = col("set type")
  const weightIdx = col("weight")
  const repsIdx = col("reps")
  const rpeIdx = col("rpe")
  const rirIdx = col("rir")
  const weightUnitIdx = col("weight unit")
  const exNotesIdx = col("exercise notes")
  const workoutNotesIdx = col("workout notes")
  const supersetIdx = col("superset group")

  // Group by workout (date + workout name)
  const workoutMap = new Map<
    string,
    {
      name: string
      date: string
      notes: string
      exercises: Map<
        string,
        {
          name: string
          equipment: string
          weightUnit: string
          notes: string
          supersetGroup: number | null
          sets: {
            setNumber: number
            setType: string
            weight: number | null
            reps: number | null
            rpe: number | null
            rir: number | null
          }[]
        }
      >
    }
  >()

  const exerciseNames = new Set<string>()

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length < 5) continue

    const workoutKey = `${r[dateIdx]}|${r[workoutIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[workoutIdx] || "Workout",
        date: r[dateIdx] || "",
        notes: workoutNotesIdx >= 0 ? r[workoutNotesIdx] || "" : "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exNameIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    if (!workout.exercises.has(exName)) {
      workout.exercises.set(exName, {
        name: exName,
        equipment: equipIdx >= 0 ? r[equipIdx] || "other" : "other",
        weightUnit: weightUnitIdx >= 0 ? r[weightUnitIdx] || "lbs" : "lbs",
        notes: exNotesIdx >= 0 ? r[exNotesIdx] || "" : "",
        supersetGroup:
          supersetIdx >= 0 && r[supersetIdx]
            ? parseInt(r[supersetIdx])
            : null,
        sets: [],
      })
    }

    workout.exercises.get(exName)!.sets.push({
      setNumber:
        parseInt(r[setNumIdx]) ||
        workout.exercises.get(exName)!.sets.length + 1,
      setType: r[setTypeIdx] || "working",
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: rpeIdx >= 0 && r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
      rir: rirIdx >= 0 && r[rirIdx] ? parseInt(r[rirIdx]) : null,
    })
  }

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
    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: "",
      status: "completed",
      startedAt: w.date || null,
      completedAt: w.date || null,
      durationSec: null,
      notes: w.notes,
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
        isWarmup: false,
        restSeconds: null,
        weightUnit: ex.weightUnit,
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: s.rir,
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
