import { describe, it, expect } from "vitest"
import { workoutTypeColor } from "../workout-type-color"

describe("workoutTypeColor", () => {
  it("returns blue classes for strength", () => {
    const c = workoutTypeColor("strength")
    expect(c.bar).toContain("blue")
    expect(c.badge).toContain("blue")
  })

  it("returns emerald classes for cardio", () => {
    const c = workoutTypeColor("cardio")
    expect(c.bar).toContain("emerald")
    expect(c.badge).toContain("emerald")
  })

  it("returns purple classes for mobility", () => {
    const c = workoutTypeColor("mobility")
    expect(c.bar).toContain("purple")
  })

  it("returns orange classes for conditioning", () => {
    const c = workoutTypeColor("conditioning")
    expect(c.bar).toContain("orange")
  })

  it("returns zinc classes for other", () => {
    const c = workoutTypeColor("other")
    expect(c.bar).toContain("zinc")
  })

  it("falls back to other for unknown types", () => {
    const c = workoutTypeColor("nonsense")
    expect(c).toEqual(workoutTypeColor("other"))
  })

  it("returns a label for each type", () => {
    expect(workoutTypeColor("strength").label).toBe("Strength")
    expect(workoutTypeColor("cardio").label).toBe("Cardio")
    expect(workoutTypeColor("mobility").label).toBe("Mobility")
    expect(workoutTypeColor("conditioning").label).toBe("Conditioning")
    expect(workoutTypeColor("other").label).toBe("Other")
  })
})
