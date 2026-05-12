import { describe, it, expect } from "vitest"
import { computeDeviation } from "../src/lib/coaching-deviation"

const planned = {
  exercises: [
    {
      id: "we-1",
      exerciseId: "ex-squat",
      order: 0,
      name: "Squat",
      sets: [{ setNumber: 1 }, { setNumber: 2 }, { setNumber: 3 }],
    },
    {
      id: "we-2",
      exerciseId: "ex-bench",
      order: 1,
      name: "Bench",
      sets: [{ setNumber: 1 }, { setNumber: 2 }],
    },
  ],
}

describe("computeDeviation", () => {
  it("reports no deviation when the clone matches the plan", () => {
    const actual = {
      exercises: [
        {
          id: "we-a",
          exerciseId: "ex-squat",
          order: 0,
          name: "Squat",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
            { setNumber: 3, completed: true },
          ],
        },
        {
          id: "we-b",
          exerciseId: "ex-bench",
          order: 1,
          name: "Bench",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
          ],
        },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.swappedExercises).toHaveLength(0)
    expect(d.addedExercises).toHaveLength(0)
    expect(d.removedExercises).toHaveLength(0)
    expect(d.skippedSets).toHaveLength(0)
    expect(d.addedSets).toHaveLength(0)
    expect(d.summary).toBe("on plan")
  })

  it("flags swapped exercises", () => {
    const actual = {
      exercises: [
        {
          id: "we-a",
          exerciseId: "ex-front-squat",
          order: 0,
          name: "Front Squat",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
            { setNumber: 3, completed: true },
          ],
        },
        {
          id: "we-b",
          exerciseId: "ex-bench",
          order: 1,
          name: "Bench",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
          ],
        },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.swappedExercises).toEqual([{ order: 0, from: "Squat", to: "Front Squat" }])
    expect(d.summary).toContain("swapped 1 exercise")
  })

  it("counts skipped sets", () => {
    const actual = {
      exercises: [
        {
          id: "we-a",
          exerciseId: "ex-squat",
          order: 0,
          name: "Squat",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: false },
            { setNumber: 3, completed: false },
          ],
        },
        {
          id: "we-b",
          exerciseId: "ex-bench",
          order: 1,
          name: "Bench",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
          ],
        },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.skippedSets).toHaveLength(2)
    expect(d.summary).toContain("skipped 2 sets")
  })

  it("counts added/removed exercises", () => {
    const actual = {
      exercises: [
        {
          id: "we-a",
          exerciseId: "ex-squat",
          order: 0,
          name: "Squat",
          sets: [{ setNumber: 1, completed: true }],
        },
        {
          id: "we-c",
          exerciseId: "ex-curl",
          order: 1,
          name: "Curl",
          sets: [{ setNumber: 1, completed: true }],
        },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.removedExercises.map((e) => e.name)).toContain("Bench")
    expect(d.addedExercises.map((e) => e.name)).toContain("Curl")
  })

  it("counts added sets (sets present in actual but not in plan, marked completed)", () => {
    const actual = {
      exercises: [
        {
          id: "we-a",
          exerciseId: "ex-squat",
          order: 0,
          name: "Squat",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
            { setNumber: 3, completed: true },
            { setNumber: 4, completed: true },
          ],
        },
        {
          id: "we-b",
          exerciseId: "ex-bench",
          order: 1,
          name: "Bench",
          sets: [
            { setNumber: 1, completed: true },
            { setNumber: 2, completed: true },
          ],
        },
      ],
    }
    const d = computeDeviation(planned, actual)
    expect(d.addedSets).toEqual([{ exerciseName: "Squat", setNumber: 4 }])
    expect(d.summary).toContain("added 1 set")
  })
})
