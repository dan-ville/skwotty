type PlanExercise = {
  id: string
  exerciseId: string
  order: number
  name: string
  sets: { setNumber: number }[]
}

type ActualExercise = {
  id: string
  exerciseId: string
  order: number
  name: string
  sets: { setNumber: number; completed: boolean }[]
}

export type Deviation = {
  swappedExercises: { order: number; from: string; to: string }[]
  addedExercises: { exerciseId: string; name: string; order: number }[]
  removedExercises: { exerciseId: string; name: string; order: number }[]
  skippedSets: { exerciseName: string; setNumber: number }[]
  addedSets: { exerciseName: string; setNumber: number }[]
  summary: string
}

export function computeDeviation(
  planned: { exercises: PlanExercise[] },
  actual: { exercises: ActualExercise[] },
): Deviation {
  const plannedByOrder = new Map<number, PlanExercise>(planned.exercises.map((e) => [e.order, e]))
  const actualByOrder = new Map<number, ActualExercise>(actual.exercises.map((e) => [e.order, e]))
  const plannedExerciseIds = new Set(planned.exercises.map((e) => e.exerciseId))
  const actualExerciseIds = new Set(actual.exercises.map((e) => e.exerciseId))

  const swappedExercises: Deviation["swappedExercises"] = []
  const addedExercises: Deviation["addedExercises"] = []
  const removedExercises: Deviation["removedExercises"] = []
  const skippedSets: Deviation["skippedSets"] = []
  const addedSets: Deviation["addedSets"] = []

  // Removed: exerciseId in plan but not in actual (regardless of position).
  for (const p of planned.exercises) {
    if (!actualExerciseIds.has(p.exerciseId)) {
      removedExercises.push({ exerciseId: p.exerciseId, name: p.name, order: p.order })
    }
  }
  // Added: exerciseId in actual but not in plan.
  for (const a of actual.exercises) {
    if (!plannedExerciseIds.has(a.exerciseId)) {
      addedExercises.push({ exerciseId: a.exerciseId, name: a.name, order: a.order })
    }
  }

  // Per-position pass: detect swaps and set-level diffs for matched positions.
  const positions = new Set<number>([...plannedByOrder.keys(), ...actualByOrder.keys()])
  for (const pos of positions) {
    const p = plannedByOrder.get(pos)
    const a = actualByOrder.get(pos)
    if (!p || !a) continue  // missing position handled by removed/added above

    if (p.exerciseId !== a.exerciseId) {
      swappedExercises.push({ order: pos, from: p.name, to: a.name })
      continue  // sets diff doesn't apply when exercises differ
    }

    const plannedSets = new Set(p.sets.map((s) => s.setNumber))
    const actualSetMap = new Map(a.sets.map((s) => [s.setNumber, s.completed]))
    for (const setNum of plannedSets) {
      if (!actualSetMap.has(setNum) || actualSetMap.get(setNum) === false) {
        skippedSets.push({ exerciseName: p.name, setNumber: setNum })
      }
    }
    for (const [setNum, completed] of actualSetMap) {
      if (!plannedSets.has(setNum) && completed) {
        addedSets.push({ exerciseName: p.name, setNumber: setNum })
      }
    }
  }

  const parts: string[] = []
  if (swappedExercises.length) parts.push(`swapped ${swappedExercises.length} exercise${plural(swappedExercises.length)}`)
  if (addedExercises.length) parts.push(`added ${addedExercises.length} exercise${plural(addedExercises.length)}`)
  if (removedExercises.length) parts.push(`removed ${removedExercises.length} exercise${plural(removedExercises.length)}`)
  if (addedSets.length) parts.push(`added ${addedSets.length} set${plural(addedSets.length)}`)
  if (skippedSets.length) parts.push(`skipped ${skippedSets.length} set${plural(skippedSets.length)}`)
  const summary = parts.length === 0 ? "on plan" : parts.join(" · ")

  return { swappedExercises, addedExercises, removedExercises, skippedSets, addedSets, summary }
}

function plural(n: number): string {
  return n === 1 ? "" : "s"
}
