import { describe, it, expect } from "vitest"
import { monthGridDates, programWeekDayForDate } from "../month-grid"

describe("monthGridDates", () => {
  it("returns 35 cells (5 rows of 7) for a month that fits in 5 weeks", () => {
    // Jun 2026: starts Mon Jun 1, ends Tue Jun 30 → Sun-anchored grid spans 5 weeks
    const cells = monthGridDates(2026, 6)
    expect(cells).toHaveLength(35)
  })

  it("returns 42 cells (6 rows of 7) when the month ends on a Sunday", () => {
    // May 2026: Fri May 1 → Sun May 31. Sun May 31 starts its own week, forcing 6 rows.
    const cells = monthGridDates(2026, 5)
    expect(cells).toHaveLength(42)
  })

  it("starts the grid on Sunday on or before the 1st of the month", () => {
    // May 1, 2026 is a Friday → grid starts Sun Apr 26 2026
    const cells = monthGridDates(2026, 5)
    expect(cells[0].date.toISOString().slice(0, 10)).toBe("2026-04-26")
    expect(cells[0].inMonth).toBe(false)
    expect(cells[5].date.toISOString().slice(0, 10)).toBe("2026-05-01")
    expect(cells[5].inMonth).toBe(true)
  })

  it("ends the grid on Saturday on or after the last of the month", () => {
    // May 31, 2026 is a Sunday → that's the last in-month, then 6 trailing days
    const cells = monthGridDates(2026, 5)
    // Last in-month cell should be 2026-05-31
    const lastInMonth = [...cells].reverse().find((c) => c.inMonth)!
    expect(lastInMonth.date.toISOString().slice(0, 10)).toBe("2026-05-31")
    // Grid ends Saturday after that
    const last = cells[cells.length - 1]
    expect(last.date.toISOString().slice(0, 10)).toBe("2026-06-06")
    expect(last.inMonth).toBe(false)
  })

  it("returns 42 cells when month needs 6 calendar weeks (e.g., Aug 2026)", () => {
    // August 2026: Sat Aug 1 → Mon Aug 31 → spans 6 calendar weeks (Sun-anchored)
    const cells = monthGridDates(2026, 8)
    expect(cells).toHaveLength(42)
  })

  it("each cell has a weekday 0..6 (Sun..Sat)", () => {
    const cells = monthGridDates(2026, 5)
    for (let i = 0; i < cells.length; i++) {
      expect(cells[i].date.getUTCDay()).toBe(i % 7)
    }
  })
})

describe("programWeekDayForDate", () => {
  it("returns null when date is before the anchor Sunday", () => {
    // anchor Sunday for 2026-05-13 startDate is 2026-05-10
    expect(programWeekDayForDate(new Date("2026-05-09T12:00:00Z"), "2026-05-13", 4)).toBeNull()
  })

  it("returns null when date is after the end of the program", () => {
    // 4-week program starting 2026-05-13 → ends ~2026-06-06 (5 weeks of cells anchored to Sun May 10)
    expect(programWeekDayForDate(new Date("2026-08-01T12:00:00Z"), "2026-05-13", 4)).toBeNull()
  })

  it("returns week 1 day 0 (Sun) at the anchor Sunday", () => {
    expect(programWeekDayForDate(new Date("2026-05-10T12:00:00Z"), "2026-05-13", 4))
      .toEqual({ weekNumber: 1, dayOfWeek: 0 })
  })

  it("returns week 1 day 3 (Wed) at the startDate when startDate is a Wednesday", () => {
    expect(programWeekDayForDate(new Date("2026-05-13T12:00:00Z"), "2026-05-13", 4))
      .toEqual({ weekNumber: 1, dayOfWeek: 3 })
  })

  it("returns week 2 day 1 (Mon) at startDate + 8 days when startDate is Wed", () => {
    // anchor Sun = 2026-05-10. Week 2 starts 2026-05-17 (Sun). Mon of week 2 = 2026-05-18.
    expect(programWeekDayForDate(new Date("2026-05-18T12:00:00Z"), "2026-05-13", 4))
      .toEqual({ weekNumber: 2, dayOfWeek: 1 })
  })

  it("returns week 4 day 6 at the very last day of the program", () => {
    // 4-week program anchored 2026-05-10. Week 4 day 6 = 2026-05-10 + 27 days = 2026-06-06
    expect(programWeekDayForDate(new Date("2026-06-06T12:00:00Z"), "2026-05-13", 4))
      .toEqual({ weekNumber: 4, dayOfWeek: 6 })
  })

  it("returns null when startDate is null", () => {
    expect(programWeekDayForDate(new Date("2026-05-10T12:00:00Z"), null, 4)).toBeNull()
  })
})
