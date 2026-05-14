import { describe, it, expect } from "vitest"
import { formatSetsForDisplay } from "../format-sets"

type Set = { setNumber: number; setType: string; reps: number | null }

const w = (reps: number | null, setNumber: number): Set => ({ setNumber, setType: "working", reps })

describe("formatSetsForDisplay", () => {
  it("returns empty string when there are no sets", () => {
    expect(formatSetsForDisplay([])).toBe("")
  })

  it("formats a uniform sets/reps prescription", () => {
    // 4 working sets of 8 reps → "4 × 8"
    const sets = [w(8, 1), w(8, 2), w(8, 3), w(8, 4)]
    expect(formatSetsForDisplay(sets)).toBe("4 × 8")
  })

  it("shows a range when reps vary across working sets", () => {
    // 5×5, 1×3 → "5 × 3-5"
    const sets = [w(5, 1), w(5, 2), w(5, 3), w(5, 4), w(5, 5), w(3, 6)]
    expect(formatSetsForDisplay(sets)).toBe("6 × 3-5")
  })

  it("ignores warmup sets", () => {
    const sets: Set[] = [
      { setNumber: 1, setType: "warmup", reps: 10 },
      { setNumber: 2, setType: "warmup", reps: 8 },
      w(5, 3),
      w(5, 4),
      w(5, 5),
    ]
    expect(formatSetsForDisplay(sets)).toBe("3 × 5")
  })

  it("returns just the set count when reps are unset", () => {
    const sets: Set[] = [
      { setNumber: 1, setType: "working", reps: null },
      { setNumber: 2, setType: "working", reps: null },
    ]
    expect(formatSetsForDisplay(sets)).toBe("2 sets")
  })

  it("singularizes for one set", () => {
    expect(formatSetsForDisplay([w(8, 1)])).toBe("1 × 8")
  })

  it("singularizes when only the set count is shown", () => {
    const sets: Set[] = [{ setNumber: 1, setType: "working", reps: null }]
    expect(formatSetsForDisplay(sets)).toBe("1 set")
  })

  it("returns empty when there are only warmup sets", () => {
    const sets: Set[] = [
      { setNumber: 1, setType: "warmup", reps: 10 },
      { setNumber: 2, setType: "warmup", reps: 8 },
    ]
    expect(formatSetsForDisplay(sets)).toBe("")
  })
})
