import { describe, it, expect } from "vitest"
import { parseExportData, getImportSummary, type MigrationData } from "../importer"

function makeMigrationData(overrides: Partial<MigrationData> = {}): MigrationData {
  return {
    version: 1,
    exportedAt: "2024-01-15T00:00:00Z",
    user: {
      email: "test@example.com",
      name: "Test User",
      settings: {
        unitSystem: "imperial",
        defaultRestSec: 90,
        showRpe: true,
        showRir: false,
        bodyweight: null,
        defaultRepsMin: 8,
        defaultRepsMax: 12,
        defaultSets: 3,
        isCoach: false,
      },
    },
    exercises: [
      {
        id: "ex-1",
        name: "Bench Press",
        category: "chest",
        primaryMuscles: '["chest"]',
        secondaryMuscles: '["triceps"]',
        equipment: "barbell",
        instructions: "",
        isCustom: true,
        isBodyweight: false,
      },
    ],
    workouts: [
      {
        id: "w-1",
        name: "Push Day",
        description: "",
        status: "completed",
        startedAt: "2024-01-15T10:00:00Z",
        completedAt: "2024-01-15T11:00:00Z",
        durationSec: 3600,
        notes: "",
        bodyweight: null,
        exercises: [
          {
            id: "we-1",
            exerciseId: "ex-1",
            order: 0,
            supersetGroup: null,
            notes: "",
            isWarmup: false,
            restSeconds: null,
            weightUnit: "lbs",
            sets: [
              {
                id: "s-1",
                setNumber: 1,
                setType: "working",
                weight: 135,
                reps: 10,
                rpe: null,
                rir: null,
                completed: true,
                isBodyweight: false,
              },
            ],
          },
        ],
      },
    ],
    templates: [],
    personalRecords: [
      {
        id: "pr-1",
        exerciseId: "ex-1",
        recordType: "max_weight",
        value: 225,
        achievedAt: "2024-01-15T00:00:00Z",
      },
    ],
    programs: [],
    coaching: { relationships: [], invites: [] },
    ...overrides,
  }
}

describe("parseExportData", () => {
  it("parses valid export JSON", () => {
    const data = makeMigrationData()
    const result = parseExportData(JSON.stringify(data))
    expect(result.version).toBe(1)
    expect(result.exercises).toHaveLength(1)
    expect(result.workouts).toHaveLength(1)
  })

  it("rejects invalid JSON", () => {
    expect(() => parseExportData("not json")).toThrow()
  })

  it("rejects JSON missing version field", () => {
    const data = { user: {}, exercises: [] }
    expect(() => parseExportData(JSON.stringify(data))).toThrow("Invalid export format")
  })

  it("rejects JSON missing user field", () => {
    const data = { version: 1, exercises: [] }
    expect(() => parseExportData(JSON.stringify(data))).toThrow("Invalid export format")
  })

  it("rejects JSON missing exercises field", () => {
    const data = { version: 1, user: {} }
    expect(() => parseExportData(JSON.stringify(data))).toThrow("Invalid export format")
  })
})

describe("parseExportData — seed exercise FK bug", () => {
  it("accepts payload where workouts reference exercise IDs missing from exercises array", () => {
    // This is the exact bug scenario: export only included custom exercises,
    // but workouts reference seed exercise IDs (e.g. Squat, Lat Pulldown)
    // that have different UUIDs on each device.
    const payload: MigrationData = {
      version: 1,
      exportedAt: "2026-02-27T02:36:26.466Z",
      user: {
        email: "",
        name: "Local User",
        settings: {
          unitSystem: "imperial",
          defaultRestSec: 90,
          showRpe: true,
          showRir: false,
          bodyweight: null,
          defaultRepsMin: 8,
          defaultRepsMax: 12,
          defaultSets: 3,
          isCoach: false,
        },
      },
      exercises: [
        {
          id: "59f05e6e-2a00-487c-b59e-ae1e75692be7",
          name: "Back Extension",
          category: "isolation",
          primaryMuscles: '["Back","Glutes","Core"]',
          secondaryMuscles: "[]",
          equipment: "machine",
          instructions: "",
          isCustom: true,
          isBodyweight: false,
        },
        {
          id: "e4097abf-1c60-4a59-89ad-8e4968658c67",
          name: "Hollow Holds",
          category: "isolation",
          primaryMuscles: '["Core"]',
          secondaryMuscles: "[]",
          equipment: "other",
          instructions: "",
          isCustom: true,
          isBodyweight: false,
        },
      ],
      workouts: [
        {
          id: "8929d39c-940d-43e9-9df8-7bd4102523ed",
          name: "Block 1 Week 3 Day 3",
          description: "",
          status: "completed",
          startedAt: "2026-02-27T02:33:35.205Z",
          completedAt: "2026-02-27T02:36:08.695Z",
          durationSec: 153,
          notes: "",
          bodyweight: null,
          exercises: [
            {
              id: "24aef6ce-5ce3-41bb-8b9a-62361819ab7c",
              exerciseId: "5534b155-5736-4358-9e85-425a84dcc4ea", // seed exercise — NOT in exercises array
              order: 0,
              supersetGroup: null,
              notes: "4 x 5 @ 60 - 65%",
              isWarmup: false,
              restSeconds: 90,
              weightUnit: "lbs",
              sets: [
                { id: "s1", setNumber: 1, setType: "working", weight: 135, reps: 5, rpe: null, rir: null, completed: true, isBodyweight: false },
              ],
            },
            {
              id: "bab0fe55-cf1e-4002-b7f1-eff965c59c60",
              exerciseId: "59f05e6e-2a00-487c-b59e-ae1e75692be7", // custom — IS in exercises array
              order: 3,
              supersetGroup: null,
              notes: "3x5 with 4 count hold",
              isWarmup: false,
              restSeconds: 90,
              weightUnit: "lbs",
              sets: [
                { id: "s2", setNumber: 1, setType: "working", weight: 0, reps: 5, rpe: null, rir: null, completed: true, isBodyweight: false },
              ],
            },
          ],
        },
      ],
      templates: [],
      personalRecords: [],
      programs: [],
      coaching: { relationships: [], invites: [] },
    }

    // parseExportData succeeds (it only checks top-level structure)
    const parsed = parseExportData(JSON.stringify(payload))
    expect(parsed.exercises).toHaveLength(2)
    expect(parsed.workouts).toHaveLength(1)
    expect(parsed.workouts[0].exercises).toHaveLength(2)

    // The bug: 4 of 6 workout exercises reference IDs NOT in the exercises array
    const exerciseIds = new Set(parsed.exercises.map((e) => e.id))
    const referencedIds = parsed.workouts[0].exercises.map((e) => e.exerciseId)
    const unresolvedIds = referencedIds.filter((id) => !exerciseIds.has(id))
    expect(unresolvedIds).toHaveLength(1) // seed exercise ID with no entry
    expect(unresolvedIds[0]).toBe("5534b155-5736-4358-9e85-425a84dcc4ea")
  })

  it("getImportSummary counts correctly even with missing exercise references", () => {
    const payload: MigrationData = {
      version: 1,
      exportedAt: "2026-02-27T00:00:00Z",
      user: {
        email: "",
        name: null,
        settings: { unitSystem: "imperial", defaultRestSec: 90, showRpe: true, showRir: false, bodyweight: null, defaultRepsMin: 8, defaultRepsMax: 12, defaultSets: 3, isCoach: false },
      },
      exercises: [
        { id: "custom-1", name: "Back Extension", category: "other", primaryMuscles: "[]", secondaryMuscles: "[]", equipment: "other", instructions: "", isCustom: true, isBodyweight: false },
      ],
      workouts: [
        {
          id: "w-1", name: "Day 1", description: "", status: "completed",
          startedAt: null, completedAt: null, durationSec: null, notes: "", bodyweight: null,
          exercises: [
            { id: "we-1", exerciseId: "seed-id-not-in-exercises", order: 0, supersetGroup: null, notes: "", isWarmup: false, restSeconds: null, weightUnit: "lbs", sets: [] },
            { id: "we-2", exerciseId: "custom-1", order: 1, supersetGroup: null, notes: "", isWarmup: false, restSeconds: null, weightUnit: "lbs", sets: [] },
          ],
        },
      ],
      templates: [],
      personalRecords: [],
      programs: [],
      coaching: { relationships: [], invites: [] },
    }

    const summary = getImportSummary(payload)
    expect(summary).toEqual({
      exercises: 1,
      workouts: 1,
      templates: 0,
      personalRecords: 0,
      programs: 0,
    })
  })
})

describe("getImportSummary", () => {
  it("returns correct counts", () => {
    const data = makeMigrationData()
    const summary = getImportSummary(data)
    expect(summary).toEqual({
      exercises: 1,
      workouts: 1,
      templates: 0,
      personalRecords: 1,
      programs: 0,
    })
  })

  it("counts multiple items correctly", () => {
    const data = makeMigrationData({
      exercises: [
        { id: "1", name: "A", category: "other", primaryMuscles: "[]", secondaryMuscles: "[]", equipment: "other", instructions: "", isCustom: true, isBodyweight: false },
        { id: "2", name: "B", category: "other", primaryMuscles: "[]", secondaryMuscles: "[]", equipment: "other", instructions: "", isCustom: true, isBodyweight: false },
        { id: "3", name: "C", category: "other", primaryMuscles: "[]", secondaryMuscles: "[]", equipment: "other", instructions: "", isCustom: true, isBodyweight: false },
      ],
      templates: [
        { id: "t-1", name: "Template", description: "", exercises: [] },
        { id: "t-2", name: "Template 2", description: "", exercises: [] },
      ],
    })

    const summary = getImportSummary(data)
    expect(summary.exercises).toBe(3)
    expect(summary.templates).toBe(2)
  })
})
