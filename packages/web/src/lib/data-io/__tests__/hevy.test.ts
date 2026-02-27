import { describe, it, expect } from "vitest"
import { parseHevyCSV } from "../import/hevy"

const HEADERS =
  "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,rpe"

function makeRow(overrides: Record<string, string> = {}): string {
  const defaults: Record<string, string> = {
    title: "Push Day",
    start_time: "2024-01-15T10:00:00Z",
    end_time: "2024-01-15T11:00:00Z",
    description: "",
    exercise_title: "Bench Press",
    superset_id: "",
    exercise_notes: "",
    set_index: "1",
    set_type: "normal",
    weight_lbs: "135",
    reps: "10",
    rpe: "",
  }
  const merged = { ...defaults, ...overrides }
  return [
    merged.title,
    merged.start_time,
    merged.end_time,
    merged.description,
    merged.exercise_title,
    merged.superset_id,
    merged.exercise_notes,
    merged.set_index,
    merged.set_type,
    merged.weight_lbs,
    merged.reps,
    merged.rpe,
  ].join(",")
}

describe("parseHevyCSV", () => {
  it("parses minimal Hevy CSV into correct MigrationData shape", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseHevyCSV(csv)

    expect(result.version).toBe(1)
    expect(result.exercises).toHaveLength(1)
    expect(result.exercises[0].name).toBe("Bench Press")
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].name).toBe("Push Day")
    expect(result.workouts[0].exercises).toHaveLength(1)
    expect(result.workouts[0].exercises[0].sets).toHaveLength(1)
    expect(result.workouts[0].exercises[0].sets[0].weight).toBe(135)
    expect(result.workouts[0].exercises[0].sets[0].reps).toBe(10)
  })

  it("groups multiple sets into the same workout and exercise", () => {
    const csv = [
      HEADERS,
      makeRow({ set_index: "1", weight_lbs: "135", reps: "10" }),
      makeRow({ set_index: "2", weight_lbs: "155", reps: "8" }),
      makeRow({ set_index: "3", weight_lbs: "175", reps: "6" }),
    ].join("\n")

    const result = parseHevyCSV(csv)
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].exercises[0].sets).toHaveLength(3)
    expect(result.workouts[0].exercises[0].sets[1].weight).toBe(155)
  })

  it("groups different exercises within the same workout", () => {
    const csv = [
      HEADERS,
      makeRow({ exercise_title: "Bench Press" }),
      makeRow({ exercise_title: "Overhead Press" }),
    ].join("\n")

    const result = parseHevyCSV(csv)
    expect(result.workouts).toHaveLength(1)
    expect(result.workouts[0].exercises).toHaveLength(2)
    expect(result.exercises).toHaveLength(2)
  })

  it("separates different workouts by title+start_time", () => {
    const csv = [
      HEADERS,
      makeRow({ title: "Push Day", start_time: "2024-01-15T10:00:00Z" }),
      makeRow({ title: "Pull Day", start_time: "2024-01-16T10:00:00Z" }),
    ].join("\n")

    const result = parseHevyCSV(csv)
    expect(result.workouts).toHaveLength(2)
  })

  it("maps set types correctly", () => {
    const csv = [
      HEADERS,
      makeRow({ set_index: "1", set_type: "warmup" }),
      makeRow({ set_index: "2", set_type: "normal" }),
      makeRow({ set_index: "3", set_type: "dropset" }),
      makeRow({ set_index: "4", set_type: "failure" }),
    ].join("\n")

    const result = parseHevyCSV(csv)
    const sets = result.workouts[0].exercises[0].sets
    expect(sets[0].setType).toBe("warmup")
    expect(sets[1].setType).toBe("working")
    expect(sets[2].setType).toBe("drop")
    expect(sets[3].setType).toBe("failure")
  })

  it("computes duration from start and end times", () => {
    const csv = [
      HEADERS,
      makeRow({
        start_time: "2024-01-15T10:00:00Z",
        end_time: "2024-01-15T11:30:00Z",
      }),
    ].join("\n")

    const result = parseHevyCSV(csv)
    // 1.5 hours = 5400 seconds
    expect(result.workouts[0].durationSec).toBe(5400)
  })

  it("sets weight unit to lbs", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseHevyCSV(csv)
    expect(result.workouts[0].exercises[0].weightUnit).toBe("lbs")
  })

  it("throws on empty CSV", () => {
    expect(() => parseHevyCSV("")).toThrow("no data rows")
    expect(() => parseHevyCSV(HEADERS)).toThrow("no data rows")
  })

  it("includes default metadata fields", () => {
    const csv = `${HEADERS}\n${makeRow()}`
    const result = parseHevyCSV(csv)
    expect(result.templates).toEqual([])
    expect(result.personalRecords).toEqual([])
    expect(result.programs).toEqual([])
    expect(result.user.settings.unitSystem).toBe("imperial")
  })
})
