import { describe, it, expect } from "vitest"
import { getSetRowCapabilities, getExerciseCardCapabilities } from "../capabilities"

describe("getSetRowCapabilities", () => {
  it("template mode enables the %1RM toggle and disables completion + previous-hint", () => {
    const c = getSetRowCapabilities("template", { isBodyweight: false })
    expect(c.showPrescribedToggle).toBe(true)
    expect(c.showPrescribedBadge).toBe(false)
    expect(c.showPreviousHint).toBe("none")
    expect(c.showCompleteCheck).toBe(false)
    expect(c.draggable).toBe(true)
  })

  it("live mode disables the %1RM toggle, shows the read-only badge, and gates drag on reorderMode", () => {
    const off = getSetRowCapabilities("live", { isBodyweight: false, reorderMode: false })
    expect(off.showPrescribedToggle).toBe(false)
    expect(off.showPrescribedBadge).toBe(true)
    expect(off.showCompleteCheck).toBe(true)
    expect(off.showPreviousHint).toBe("placeholder")
    expect(off.draggable).toBe(false)

    const on = getSetRowCapabilities("live", { isBodyweight: false, reorderMode: true })
    expect(on.draggable).toBe(true)
  })

  it("live mode on mobile uses ghost-button previous hint", () => {
    const c = getSetRowCapabilities("live", { isBodyweight: false, mobile: true })
    expect(c.showPreviousHint).toBe("ghost-button")
    expect(c.mobile).toBe(true)
  })

  it("bodyweight hides the weight column in every mode", () => {
    for (const m of ["template", "planned", "log", "live", "completed"] as const) {
      const c = getSetRowCapabilities(m, { isBodyweight: true })
      expect(c.showWeight).toBe(false)
    }
  })

  it("completed mode behaves like live for badge/check, but draggable defaults off without reorderMode", () => {
    const c = getSetRowCapabilities("completed", { isBodyweight: false })
    expect(c.showCompleteCheck).toBe(true)
    expect(c.showPrescribedBadge).toBe(true)
    expect(c.draggable).toBe(false)
  })

  it("trackDuration swaps reps→duration only in live/completed modes", () => {
    expect(getSetRowCapabilities("live", { isBodyweight: false, trackDuration: true }).showDuration).toBe(true)
    expect(getSetRowCapabilities("template", { isBodyweight: false, trackDuration: true }).showDuration).toBe(false)
  })
})

describe("getExerciseCardCapabilities", () => {
  it("batch modes always show the drag handle and superset/duplicate/trash toolbar", () => {
    for (const m of ["template", "planned", "log"] as const) {
      const c = getExerciseCardCapabilities(m, {})
      expect(c.showCardDragHandle).toBe(true)
      expect(c.showBatchToolbar).toBe(true)
      expect(c.showLiveToolbar).toBe(false)
      expect(c.showSupersetToggle).toBe(true)
      expect(c.warmupTreatment).toBe(false)
    }
  })

  it("live mode hides the drag handle until reorderMode is on, and uses the live toolbar + completed counter + warmup treatment", () => {
    const off = getExerciseCardCapabilities("live", { reorderMode: false })
    expect(off.showCardDragHandle).toBe(false)
    expect(off.showLiveToolbar).toBe(true)
    expect(off.showCompletedCounter).toBe(true)
    expect(off.warmupTreatment).toBe(true)
    expect(off.showCollapseToggle).toBe(true)
    expect(off.showSupersetToggle).toBe(false)

    const on = getExerciseCardCapabilities("live", { reorderMode: true })
    expect(on.showCardDragHandle).toBe(true)
  })
})
