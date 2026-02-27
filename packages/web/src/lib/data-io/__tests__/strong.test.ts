import { describe, it, expect } from "vitest"
import { parseStrongCSV } from "../import/strong"

const HEADERS = "Date,Workout Name,Duration,Exercise Name,Set Order,Weight (lbs),Reps,RPE,Workout Notes"

function makeRow(overrides: Record<string, string> = {}): string {
  const defaults: Record<string, string> = {
    Date: "2024-01-15 10:00:00",
    "Workout Name": "Push Day",
    Duration: "1h 0m 0s",
    "Exercise Name": "Bench Press",
    "Set Order": "1",
    "Weight (lbs)": "135",
    Reps: "10",
    RPE: "",
    "Workout Notes": "",
  }
  const merged = { ...defaults, ...overrides }
  return [
    merged.Date,
    merged["Workout Name"],
    merged.Duration,
    merged["Exercise Name"],
    merged["Set Order"],
    merged["Weight (lbs)"],
    merged.Reps,
    merged.RPE,
    merged["Workout Notes"],
  ].join(",")
}

describe("parseStrongCSV", () => {
  it("parses minimal Strong CSV into correct MigrationData shape", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseStrongCSV(csv)

    expect(result.version).toBe(1)
    expect(result.exercises).toHaveLength(1)
    expect(result.exercises[0].name).toBe("Bench Press")
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].name).toBe("Push Day")
    expect(result.workouts[0].exercises[0].sets[0].weight).toBe(135)
    expect(result.workouts[0].exercises[0].sets[0].reps).toBe(10)
  })

  it("detects lbs weight unit from header", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseStrongCSV(csv)
    expect(result.workouts[0].exercises[0].weightUnit).toBe("lbs")
  })

  it("detects kg weight unit from header", () => {
    const kgHeaders = "Date,Workout Name,Duration,Exercise Name,Set Order,Weight (kgs),Reps,RPE,Workout Notes"
    const csv = `${kgHeaders}\n${makeRow()}`
    const result = parseStrongCSV(csv)
    expect(result.workouts[0].exercises[0].weightUnit).toBe("kg")
  })

  it("parses full duration format (hours, minutes, seconds)", () => {
    const csv = `${HEADERS}\n${makeRow({ Duration: "1h 23m 45s" })}`
    const result = parseStrongCSV(csv)
    // 1*3600 + 23*60 + 45 = 3600 + 1380 + 45 = 5025
    expect(result.workouts[0].durationSec).toBe(5025)
  })

  it("parses minutes-only duration", () => {
    const csv = `${HEADERS}\n${makeRow({ Duration: "45m 30s" })}`
    const result = parseStrongCSV(csv)
    expect(result.workouts[0].durationSec).toBe(2730)
  })

  it("returns null duration for empty string", () => {
    const csv = `${HEADERS}\n${makeRow({ Duration: "" })}`
    const result = parseStrongCSV(csv)
    expect(result.workouts[0].durationSec).toBeNull()
  })

  it("groups multiple workouts by date + name", () => {
    const csv = [
      HEADERS,
      makeRow({ Date: "2024-01-15 10:00:00", "Workout Name": "Push" }),
      makeRow({ Date: "2024-01-16 10:00:00", "Workout Name": "Pull" }),
    ].join("\n")

    const result = parseStrongCSV(csv)
    expect(result.workouts).toHaveLength(2)
  })

  it("groups multiple exercises in the same workout", () => {
    const csv = [
      HEADERS,
      makeRow({ "Exercise Name": "Bench Press" }),
      makeRow({ "Exercise Name": "Overhead Press" }),
    ].join("\n")

    const result = parseStrongCSV(csv)
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].exercises).toHaveLength(2)
    expect(result.exercises).toHaveLength(2)
  })

  it("groups multiple sets for the same exercise", () => {
    const csv = [
      HEADERS,
      makeRow({ "Set Order": "1", "Weight (lbs)": "135" }),
      makeRow({ "Set Order": "2", "Weight (lbs)": "155" }),
      makeRow({ "Set Order": "3", "Weight (lbs)": "175" }),
    ].join("\n")

    const result = parseStrongCSV(csv)
    const sets = result.workouts[0].exercises[0].sets
    expect(sets).toHaveLength(3)
    expect(sets[0].weight).toBe(135)
    expect(sets[2].weight).toBe(175)
  })

  it("throws on empty CSV", () => {
    expect(() => parseStrongCSV("")).toThrow("no data rows")
  })

  it("sets all sets to working type", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseStrongCSV(csv)
    expect(result.workouts[0].exercises[0].sets[0].setType).toBe("working")
  })
})
