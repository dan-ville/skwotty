import { describe, it, expect } from "vitest"
import { parseSkwottyCSV } from "../import/skwotty-csv"

const HEADERS =
  "Date,Workout Name,Exercise Name,Equipment,Set Number,Set Type,Weight,Reps,RPE,RIR,Weight Unit,Exercise Notes,Workout Notes,Superset Group"

function makeRow(overrides: Record<string, string> = {}): string {
  const defaults: Record<string, string> = {
    Date: "2024-01-15",
    "Workout Name": "Push Day",
    "Exercise Name": "Bench Press",
    Equipment: "barbell",
    "Set Number": "1",
    "Set Type": "working",
    Weight: "135",
    Reps: "10",
    RPE: "8",
    RIR: "2",
    "Weight Unit": "lbs",
    "Exercise Notes": "",
    "Workout Notes": "",
    "Superset Group": "",
  }
  const merged = { ...defaults, ...overrides }
  return [
    merged.Date,
    merged["Workout Name"],
    merged["Exercise Name"],
    merged.Equipment,
    merged["Set Number"],
    merged["Set Type"],
    merged.Weight,
    merged.Reps,
    merged.RPE,
    merged.RIR,
    merged["Weight Unit"],
    merged["Exercise Notes"],
    merged["Workout Notes"],
    merged["Superset Group"],
  ].join(",")
}

describe("parseSkwottyCSV", () => {
  it("parses minimal Skwotty CSV into correct structure", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseSkwottyCSV(csv)

    expect(result.version).toBe(1)
    expect(result.exercises).toHaveLength(1)
    expect(result.exercises[0].name).toBe("Bench Press")
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].name).toBe("Push Day")
  })

  it("preserves weight unit from CSV data", () => {
    const csv = [
      HEADERS,
      makeRow({ "Weight Unit": "kg", Weight: "60" }),
    ].join("\n")

    const result = parseSkwottyCSV(csv)
    expect(result.workouts[0].exercises[0].weightUnit).toBe("kg")
  })

  it("preserves RPE and RIR values", () => {
    const csv = `${HEADERS}\n${makeRow({ RPE: "9", RIR: "1" })}`
    const result = parseSkwottyCSV(csv)
    const set = result.workouts[0].exercises[0].sets[0]
    expect(set.rpe).toBe(9)
    expect(set.rir).toBe(1)
  })

  it("preserves superset group", () => {
    const csv = `${HEADERS}\n${makeRow({ "Superset Group": "1" })}`
    const result = parseSkwottyCSV(csv)
    expect(result.workouts[0].exercises[0].supersetGroup).toBe(1)
  })

  it("handles null superset group when empty", () => {
    const csv = `${HEADERS}\n${makeRow({ "Superset Group": "" })}`
    const result = parseSkwottyCSV(csv)
    expect(result.workouts[0].exercises[0].supersetGroup).toBeNull()
  })

  it("preserves set type", () => {
    const csv = [
      HEADERS,
      makeRow({ "Set Number": "1", "Set Type": "warmup" }),
      makeRow({ "Set Number": "2", "Set Type": "working" }),
      makeRow({ "Set Number": "3", "Set Type": "drop" }),
    ].join("\n")

    const result = parseSkwottyCSV(csv)
    const sets = result.workouts[0].exercises[0].sets
    expect(sets[0].setType).toBe("warmup")
    expect(sets[1].setType).toBe("working")
    expect(sets[2].setType).toBe("drop")
  })

  it("handles multiple workouts", () => {
    const csv = [
      HEADERS,
      makeRow({ Date: "2024-01-15", "Workout Name": "Push Day" }),
      makeRow({ Date: "2024-01-16", "Workout Name": "Pull Day", "Exercise Name": "Barbell Row" }),
    ].join("\n")

    const result = parseSkwottyCSV(csv)
    expect(result.workouts).toHaveLength(2)
    expect(result.exercises).toHaveLength(2)
  })

  it("handles multiple exercises in one workout", () => {
    const csv = [
      HEADERS,
      makeRow({ "Exercise Name": "Bench Press" }),
      makeRow({ "Exercise Name": "Overhead Press" }),
    ].join("\n")

    const result = parseSkwottyCSV(csv)
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].exercises).toHaveLength(2)
  })

  it("throws on empty CSV", () => {
    expect(() => parseSkwottyCSV("")).toThrow("no data rows")
  })

  it("includes default metadata", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseSkwottyCSV(csv)
    expect(result.templates).toEqual([])
    expect(result.personalRecords).toEqual([])
    expect(result.user.settings.unitSystem).toBe("imperial")
  })
})
