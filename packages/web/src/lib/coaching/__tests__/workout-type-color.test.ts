import { describe, it, expect } from "vitest"
import { workoutTypeColor } from "../workout-type-color"

describe("workoutTypeColor", () => {
  it("returns blue classes for strength", () => {
    const c = workoutTypeColor("strength")
    expect(c.bar).toBe("bg-blue-500")
    expect(c.badge).toBe("border-blue-500/40 bg-blue-500/10 text-blue-300")
  })

  it("returns emerald classes for cardio", () => {
    const c = workoutTypeColor("cardio")
    expect(c.bar).toBe("bg-emerald-500")
    expect(c.badge).toBe("border-emerald-500/40 bg-emerald-500/10 text-emerald-300")
  })

  it("returns purple classes for mobility", () => {
    const c = workoutTypeColor("mobility")
    expect(c.bar).toBe("bg-purple-500")
    expect(c.badge).toBe("border-purple-500/40 bg-purple-500/10 text-purple-300")
  })

  it("returns orange classes for conditioning", () => {
    const c = workoutTypeColor("conditioning")
    expect(c.bar).toBe("bg-orange-500")
    expect(c.badge).toBe("border-orange-500/40 bg-orange-500/10 text-orange-300")
  })

  it("returns zinc classes for other", () => {
    const c = workoutTypeColor("other")
    expect(c.bar).toBe("bg-zinc-500")
    expect(c.badge).toBe("border-zinc-500/40 bg-zinc-500/10 text-zinc-300")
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
