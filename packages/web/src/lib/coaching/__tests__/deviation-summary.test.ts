import { describe, it, expect } from "vitest"
import { formatDeviationSummary } from "../deviation-summary"
import type { DeviationSummary } from "@/lib/api/types"

function empty(): DeviationSummary {
  return {
    swappedExercises: [],
    addedExercises: [],
    removedExercises: [],
    skippedSets: [],
    addedSets: [],
    summary: "",
  }
}

const swap = (order: number, from: string, to: string) => ({ order, from, to })
const exRef = (i: number) => ({ exerciseId: `ex-${i}`, name: `Exercise ${i}`, order: i })
const setRef = (name: string, n: number) => ({ exerciseName: name, setNumber: n })

describe("formatDeviationSummary", () => {
  it("returns null when no deviations", () => {
    expect(formatDeviationSummary(empty())).toBeNull()
  })

  it("singular exercise swap", () => {
    expect(formatDeviationSummary({ ...empty(), swappedExercises: [swap(0, "Squat", "Hack Squat")] })).toBe("swapped 1 exercise")
  })

  it("plural swap + added", () => {
    expect(formatDeviationSummary({
      ...empty(),
      swappedExercises: [swap(0, "A", "B"), swap(1, "C", "D")],
      addedExercises: [exRef(3)],
    })).toBe("swapped 2 exercises · added 1 exercise")
  })

  it("removed + skipped + added sets", () => {
    expect(formatDeviationSummary({
      ...empty(),
      removedExercises: [exRef(1)],
      skippedSets: [setRef("Bench", 3)],
      addedSets: [setRef("Bench", 4), setRef("Bench", 5)],
    })).toBe("removed 1 exercise · skipped 1 set · added 2 sets")
  })

  it("preserves order: swapped, added, removed exercises, then skipped, added sets", () => {
    expect(formatDeviationSummary({
      swappedExercises: [swap(0, "A", "B")],
      addedExercises: [exRef(2)],
      removedExercises: [exRef(3)],
      skippedSets: [setRef("Bench", 1)],
      addedSets: [setRef("Bench", 2)],
      summary: "",
    })).toBe("swapped 1 exercise · added 1 exercise · removed 1 exercise · skipped 1 set · added 1 set")
  })
})
