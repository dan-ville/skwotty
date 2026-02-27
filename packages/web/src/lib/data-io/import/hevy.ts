import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseHevyCSV(content: string, delimiter = ","): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("Hevy CSV has no data rows")

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const titleIdx = col("title")
  const startIdx = col("start_time")
  const endIdx = col("end_time")
  const descIdx = col("description")
  const exTitleIdx = col("exercise_title")
  const supersetIdx = col("superset_id")
  const exNotesIdx = col("exercise_notes")
  const setIdxCol = col("set_index")
  const setTypeIdx = col("set_type")
  const weightIdx = col("weight_lbs")
  const repsIdx = col("reps")
  const rpeIdx = col("rpe")

  // Group by workout (title + start_time)
  const workoutMap = new Map<
    string,
    {
      name: string
      startedAt: string | null
      completedAt: string | null
      description: string
      exercises: Map<
        string,
        {
          name: string
          supersetGroup: number | null
          notes: string
          sets: {
            setNumber: number
            setType: string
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
    if (r.length < headers.length) continue

    const workoutKey = `${r[titleIdx]}|${r[startIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[titleIdx] || "Workout",
        startedAt: r[startIdx] || null,
        completedAt: r[endIdx] || null,
        description: r[descIdx] || "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exTitleIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    // Use exercise name + superset_id as key (Hevy can repeat exercises)
    const exKey = `${exName}|${r[supersetIdx] || ""}`
    if (!workout.exercises.has(exKey)) {
      workout.exercises.set(exKey, {
        name: exName,
        supersetGroup: r[supersetIdx]
          ? parseInt(r[supersetIdx]) || null
          : null,
        notes: r[exNotesIdx] || "",
        sets: [],
      })
    }

    workout.exercises.get(exKey)!.sets.push({
      setNumber:
        parseInt(r[setIdxCol]) ||
        workout.exercises.get(exKey)!.sets.length + 1,
      setType: mapHevySetType(r[setTypeIdx]),
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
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
    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: w.description,
      status: "completed",
      startedAt: w.startedAt,
      completedAt: w.completedAt,
      durationSec: computeDuration(w.startedAt, w.completedAt),
      notes: "",
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
        isWarmup: false,
        restSeconds: null,
        weightUnit: "lbs",
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: s.setType,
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

function mapHevySetType(type: string): string {
  const t = (type || "").toLowerCase().trim()
  if (t === "normal" || t === "working" || t === "") return "working"
  if (t === "warmup" || t === "warm up") return "warmup"
  if (t === "dropset" || t === "drop set") return "drop"
  if (t === "failure") return "failure"
  return "working"
}

function computeDuration(
  start: string | null,
  end: string | null,
): number | null {
  if (!start || !end) return null
  const diff = new Date(end).getTime() - new Date(start).getTime()
  return diff > 0 ? Math.round(diff / 1000) : null
}
