import { describe, it, expect } from "vitest"
import {
  createWorkoutDto,
  updateWorkoutDto,
  listWorkoutsQuery,
  addExerciseDto,
  updateExerciseDto as updateWorkoutExerciseDto,
  reorderExercisesDto,
  addSetDto,
  updateSetDto,
  batchUpdateSetsDto,
  previousSetsQuery,
} from "../workout.dto"

describe("createWorkoutDto", () => {
  it("accepts empty object (all fields optional)", () => {
    expect(createWorkoutDto.safeParse({}).success).toBe(true)
  })

  it("accepts full valid input", () => {
    const result = createWorkoutDto.safeParse({
      name: "Push Day",
      description: "Chest and triceps",
      sourceBlueprintId: "abc-123",
      notes: "Feeling strong",
      bodyweight: 185,
      status: "in_progress",
      exercises: [
        {
          exerciseId: "ex-1",
          order: 0,
          sets: [{ setNumber: 1, weight: 135, reps: 10 }],
        },
      ],
    })
    expect(result.success).toBe(true)
  })

  it("accepts all valid workout statuses", () => {
    for (const status of ["planned", "in_progress", "completed"]) {
      expect(createWorkoutDto.safeParse({ status }).success).toBe(true)
    }
  })

  it("rejects 'template' as a status (templates now live in workout_blueprints)", () => {
    expect(createWorkoutDto.safeParse({ status: "template" }).success).toBe(false)
  })

  it("rejects invalid status", () => {
    expect(createWorkoutDto.safeParse({ status: "cancelled" }).success).toBe(false)
  })

  it("accepts null bodyweight", () => {
    expect(createWorkoutDto.safeParse({ bodyweight: null }).success).toBe(true)
  })
})

describe("updateWorkoutDto", () => {
  it("accepts empty object", () => {
    expect(updateWorkoutDto.safeParse({}).success).toBe(true)
  })

  it("accepts status transition", () => {
    expect(updateWorkoutDto.safeParse({ status: "completed" }).success).toBe(true)
  })

  it("accepts date strings", () => {
    const result = updateWorkoutDto.safeParse({
      startedAt: "2026-01-01T10:00:00Z",
      completedAt: "2026-01-01T11:00:00Z",
    })
    expect(result.success).toBe(true)
  })
})

describe("listWorkoutsQuery", () => {
  it("accepts empty object", () => {
    expect(listWorkoutsQuery.safeParse({}).success).toBe(true)
  })

  it("accepts date range filters", () => {
    const result = listWorkoutsQuery.safeParse({
      status: "completed",
      from: "2026-01-01",
      to: "2026-02-01",
    })
    expect(result.success).toBe(true)
  })
})

describe("addExerciseDto", () => {
  it("requires exerciseId", () => {
    expect(addExerciseDto.safeParse({}).success).toBe(false)
    expect(addExerciseDto.safeParse({ exerciseId: "ex-1" }).success).toBe(true)
  })

  it("accepts optional fields", () => {
    const result = addExerciseDto.safeParse({
      exerciseId: "ex-1",
      supersetGroup: 1,
      notes: "Focus on form",
      sets: 4,
      isWarmup: true,
    })
    expect(result.success).toBe(true)
  })

  it("accepts null supersetGroup", () => {
    expect(
      addExerciseDto.safeParse({ exerciseId: "ex-1", supersetGroup: null }).success
    ).toBe(true)
  })
})

describe("updateWorkoutExerciseDto", () => {
  it("accepts empty object", () => {
    expect(updateWorkoutExerciseDto.safeParse({}).success).toBe(true)
  })

  it("accepts all optional fields", () => {
    const result = updateWorkoutExerciseDto.safeParse({
      order: 2,
      supersetGroup: 1,
      notes: "Superset with curls",
      restSeconds: 90,
      weightUnit: "kg",
    })
    expect(result.success).toBe(true)
  })
})

describe("reorderExercisesDto", () => {
  it("requires exerciseIds array", () => {
    expect(reorderExercisesDto.safeParse({}).success).toBe(false)
    expect(reorderExercisesDto.safeParse({ exerciseIds: [] }).success).toBe(true)
  })

  it("accepts string array", () => {
    expect(
      reorderExercisesDto.safeParse({ exerciseIds: ["a", "b", "c"] }).success
    ).toBe(true)
  })

  it("rejects non-string array", () => {
    expect(
      reorderExercisesDto.safeParse({ exerciseIds: [1, 2, 3] }).success
    ).toBe(false)
  })
})

describe("addSetDto", () => {
  it("accepts empty object (all optional)", () => {
    expect(addSetDto.safeParse({}).success).toBe(true)
  })

  it("accepts valid set data", () => {
    const result = addSetDto.safeParse({
      setNumber: 1,
      setType: "working",
      weight: 135,
      reps: 8,
      rpe: 8,
      rir: 2,
    })
    expect(result.success).toBe(true)
  })

  it("accepts all valid set types", () => {
    for (const setType of ["warmup", "working", "drop", "amrap", "failure"]) {
      expect(addSetDto.safeParse({ setType }).success).toBe(true)
    }
  })

  it("rejects invalid set type", () => {
    expect(addSetDto.safeParse({ setType: "invalid" }).success).toBe(false)
  })

  it("rejects rpe outside 1-10 range", () => {
    expect(addSetDto.safeParse({ rpe: 0 }).success).toBe(false)
    expect(addSetDto.safeParse({ rpe: 11 }).success).toBe(false)
    expect(addSetDto.safeParse({ rpe: 1 }).success).toBe(true)
    expect(addSetDto.safeParse({ rpe: 10 }).success).toBe(true)
  })

  it("rejects rir outside 0-5 range", () => {
    expect(addSetDto.safeParse({ rir: -1 }).success).toBe(false)
    expect(addSetDto.safeParse({ rir: 6 }).success).toBe(false)
    expect(addSetDto.safeParse({ rir: 0 }).success).toBe(true)
    expect(addSetDto.safeParse({ rir: 5 }).success).toBe(true)
  })

  it("accepts null weight and reps", () => {
    expect(addSetDto.safeParse({ weight: null, reps: null }).success).toBe(true)
  })
})

describe("updateSetDto", () => {
  it("accepts empty object", () => {
    expect(updateSetDto.safeParse({}).success).toBe(true)
  })

  it("accepts completed boolean", () => {
    expect(updateSetDto.safeParse({ completed: true }).success).toBe(true)
  })
})

describe("batchUpdateSetsDto", () => {
  it("requires sets array", () => {
    expect(batchUpdateSetsDto.safeParse({}).success).toBe(false)
  })

  it("requires id on each set", () => {
    expect(
      batchUpdateSetsDto.safeParse({ sets: [{ weight: 135 }] }).success
    ).toBe(false)
    expect(
      batchUpdateSetsDto.safeParse({ sets: [{ id: "s1", weight: 135 }] }).success
    ).toBe(true)
  })

  it("accepts multiple sets", () => {
    const result = batchUpdateSetsDto.safeParse({
      sets: [
        { id: "s1", weight: 135, reps: 10 },
        { id: "s2", weight: 140, reps: 8, setNumber: 2 },
      ],
    })
    expect(result.success).toBe(true)
  })
})

describe("previousSetsQuery", () => {
  it("requires exerciseId", () => {
    expect(previousSetsQuery.safeParse({}).success).toBe(false)
    expect(previousSetsQuery.safeParse({ exerciseId: "ex-1" }).success).toBe(true)
  })
})
