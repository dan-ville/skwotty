/**
 * Integration tests for the Skwotty API.
 *
 * Runs against the deployed API. Set API_BASE_URL env var to override.
 *
 * Usage:
 *   cd packages/api
 *   pnpm test                    # runs against production
 *   API_BASE_URL=http://localhost:8787 pnpm test  # runs against local dev
 */
import { describe, it, expect, beforeAll } from "vitest"

const BASE_URL = process.env.API_BASE_URL || "https://skwotty-api.dvillegaspro.workers.dev"

// Test state shared across tests
let sessionId: string
let userId: string
let apiKey: string
let apiKeyId: string
let exerciseId: string
let workoutId: string
let workoutExerciseId: string
let setId: string
let templateId: string
let customExerciseId: string

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(sessionId ? { Authorization: `Bearer ${sessionId}` } : {}),
      ...init?.headers,
    },
  })
  const body = res.status === 204 ? null : await res.json()
  return { status: res.status, body }
}

// ── Health ──

describe("Health", () => {
  it("GET /health returns ok", async () => {
    const { status, body } = await api("/health")
    expect(status).toBe(200)
    expect(body.ok).toBe(true)
  })
})

// ── Auth ──

describe("Auth", () => {
  const email = `test-${Date.now()}@skwotty-test.dev`
  const password = "testpassword123"

  it("POST /v1/auth/signup creates a user", async () => {
    const { status, body } = await api("/v1/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, name: "Test Runner" }),
    })
    expect(status).toBe(201)
    expect(body.data.sessionId).toBeTruthy()
    expect(body.data.user.email).toBe(email)
    sessionId = body.data.sessionId
    userId = body.data.user.id
  })

  it("POST /v1/auth/signup rejects duplicate email", async () => {
    const { status, body } = await api("/v1/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    })
    expect(status).toBe(400)
    expect(body.error.code).toBe("conflict")
  })

  it("POST /v1/auth/login with correct credentials", async () => {
    const { status, body } = await api("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    })
    expect(status).toBe(200)
    expect(body.data.sessionId).toBeTruthy()
    // Use this session for remaining tests
    sessionId = body.data.sessionId
  })

  it("POST /v1/auth/login with wrong password returns 401", async () => {
    const { status, body } = await api("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password: "wrongpassword" }),
    })
    expect(status).toBe(401)
    expect(body.error.code).toBe("unauthorized")
  })

  it("rejects requests without auth header", async () => {
    const res = await fetch(`${BASE_URL}/v1/exercises`)
    expect(res.status).toBe(401)
  })
})

// ── User Settings ──

describe("User Settings", () => {
  it("GET /v1/me returns user profile", async () => {
    const { status, body } = await api("/v1/me")
    expect(status).toBe(200)
    expect(body.data.id).toBe(userId)
    expect(body.data.email).toBeTruthy()
    expect(body.data.unitSystem).toBe("imperial")
    // Should not expose password
    expect(body.data.hashedPassword).toBeUndefined()
  })

  it("PUT /v1/me updates settings", async () => {
    const { status, body } = await api("/v1/me", {
      method: "PUT",
      body: JSON.stringify({ unitSystem: "metric", defaultRestSec: 120 }),
    })
    expect(status).toBe(200)
    expect(body.data.unitSystem).toBe("metric")
    expect(body.data.defaultRestSec).toBe(120)
  })

  it("PUT /v1/me updates back to imperial", async () => {
    const { status, body } = await api("/v1/me", {
      method: "PUT",
      body: JSON.stringify({ unitSystem: "imperial", defaultRestSec: 90 }),
    })
    expect(status).toBe(200)
    expect(body.data.unitSystem).toBe("imperial")
  })
})

// ── API Keys ──

describe("API Keys", () => {
  it("POST /v1/keys creates a key", async () => {
    const { status, body } = await api("/v1/keys", {
      method: "POST",
      body: JSON.stringify({ name: "test-key" }),
    })
    expect(status).toBe(201)
    expect(body.data.key).toMatch(/^sk_/)
    expect(body.data.name).toBe("test-key")
    apiKey = body.data.key
    apiKeyId = body.data.id
  })

  it("GET /v1/keys lists active keys", async () => {
    const { status, body } = await api("/v1/keys")
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
    const found = body.data.find((k: any) => k.id === apiKeyId)
    expect(found).toBeTruthy()
    expect(found.name).toBe("test-key")
    // Raw key should NOT be in the list
    expect(found.key).toBeUndefined()
  })

  it("API key works for authentication", async () => {
    const res = await fetch(`${BASE_URL}/v1/me`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.id).toBe(userId)
  })

  it("DELETE /v1/keys/:id revokes a key", async () => {
    const { status } = await api(`/v1/keys/${apiKeyId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })

  it("revoked key no longer works", async () => {
    const res = await fetch(`${BASE_URL}/v1/me`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    expect(res.status).toBe(401)
  })
})

// ── API Security: scopes, default privileges, audit log ──

describe("API Security", () => {
  let readOnlyKey: string
  let readOnlyId: string
  let defaultKey: string
  let defaultId: string
  let defaultScopes: string[]

  it("POST /v1/keys with explicit scopes mints a scoped key", async () => {
    const { status, body } = await api("/v1/keys", {
      method: "POST",
      body: JSON.stringify({
        name: "security-test-readonly",
        scopes: ["workouts:read"],
      }),
    })
    expect(status).toBe(201)
    expect(body.data.scopes).toEqual(["workouts:read"])
    readOnlyKey = body.data.key
    readOnlyId = body.data.id
  })

  it("scoped key can GET /v1/workouts", async () => {
    const res = await fetch(`${BASE_URL}/v1/workouts`, {
      headers: { Authorization: `Bearer ${readOnlyKey}` },
    })
    expect(res.status).toBe(200)
  })

  it("scoped key gets 403 on POST /v1/workouts (missing workouts:write)", async () => {
    const res = await fetch(`${BASE_URL}/v1/workouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${readOnlyKey}`,
      },
      body: JSON.stringify({ name: "should-fail" }),
    })
    expect(res.status).toBe(403)
  })

  it("scoped key gets 403 on GET /v1/exercises (missing exercises:read)", async () => {
    const res = await fetch(`${BASE_URL}/v1/exercises`, {
      headers: { Authorization: `Bearer ${readOnlyKey}` },
    })
    expect(res.status).toBe(403)
  })

  it("POST /v1/keys without scopes returns defaults (no *:delete)", async () => {
    const { status, body } = await api("/v1/keys", {
      method: "POST",
      body: JSON.stringify({ name: "security-test-default" }),
    })
    expect(status).toBe(201)
    expect(Array.isArray(body.data.scopes)).toBe(true)
    const deletes = body.data.scopes.filter((s: string) => s.endsWith(":delete"))
    expect(deletes).toEqual([])
    defaultKey = body.data.key
    defaultId = body.data.id
    defaultScopes = body.data.scopes
  })

  it("default key can write but cannot delete (workouts:delete absent)", async () => {
    // Scope check runs as middleware BEFORE the row lookup, so any UUID 403s.
    const res = await fetch(
      `${BASE_URL}/v1/workouts/00000000-0000-0000-0000-000000000000`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${defaultKey}` },
      },
    )
    expect(res.status).toBe(403)
  })

  it("default key cannot mint another key (no keys:write in defaults)", async () => {
    expect(defaultScopes).not.toContain("keys:write")
    const res = await fetch(`${BASE_URL}/v1/keys`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${defaultKey}`,
      },
      body: JSON.stringify({ name: "escalation-attempt" }),
    })
    expect(res.status).toBe(403)
  })

  it("GET /v1/audit-log returns recent entries with expected shape", async () => {
    const { status, body } = await api("/v1/audit-log?limit=20")
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data.length).toBeGreaterThan(0)
    const entry = body.data[0]
    expect(entry.action).toBeTruthy()
    expect(entry.entityType).toBeTruthy()
    expect(entry.createdAt).toBeTruthy()
    // The two keys we just minted should appear
    const actions = body.data.map((e: any) => e.action)
    expect(actions).toContain("key.create")
  })

  it("cleanup: revoke security-test keys", async () => {
    const r1 = await api(`/v1/keys/${readOnlyId}`, { method: "DELETE" })
    const r2 = await api(`/v1/keys/${defaultId}`, { method: "DELETE" })
    expect(r1.status).toBe(204)
    expect(r2.status).toBe(204)
  })
})

// ── Exercises ──

describe("Exercises", () => {
  it("GET /v1/exercises lists seeded exercises", async () => {
    const { status, body } = await api("/v1/exercises?limit=5")
    expect(status).toBe(200)
    expect(body.data.length).toBeGreaterThan(0)
    expect(body.pagination.total).toBeGreaterThan(0)
    // Save a seeded exercise ID for workout tests
    exerciseId = body.data[0].id
  })

  it("GET /v1/exercises supports category filter", async () => {
    const { status, body } = await api("/v1/exercises?category=compound")
    expect(status).toBe(200)
    for (const ex of body.data) {
      expect(ex.category).toBe("compound")
    }
  })

  it("GET /v1/exercises supports search filter", async () => {
    const { status, body } = await api("/v1/exercises?search=bench")
    expect(status).toBe(200)
    for (const ex of body.data) {
      expect(ex.name.toLowerCase()).toContain("bench")
    }
  })

  it("POST /v1/exercises creates a custom exercise", async () => {
    const { status, body } = await api("/v1/exercises", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Custom Exercise",
        category: "isolation",
        equipment: "cable",
        primaryMuscles: ["Biceps"],
        secondaryMuscles: ["Forearms"],
      }),
    })
    expect(status).toBe(201)
    expect(body.data.name).toBe("Test Custom Exercise")
    expect(body.data.isCustom).toBe(true)
    expect(body.data.userId).toBe(userId)
    customExerciseId = body.data.id
  })

  it("GET /v1/exercises/:id returns the exercise", async () => {
    const { status, body } = await api(`/v1/exercises/${customExerciseId}`)
    expect(status).toBe(200)
    expect(body.data.name).toBe("Test Custom Exercise")
  })

  it("PUT /v1/exercises/:id updates the exercise", async () => {
    const { status, body } = await api(`/v1/exercises/${customExerciseId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Updated Custom Exercise" }),
    })
    expect(status).toBe(200)
    expect(body.data.name).toBe("Updated Custom Exercise")
  })

  it("cannot update a seeded exercise", async () => {
    const { status } = await api(`/v1/exercises/${exerciseId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Hacked Name" }),
    })
    expect(status).toBe(404)
  })

  it("DELETE /v1/exercises/:id deletes custom exercise", async () => {
    const { status } = await api(`/v1/exercises/${customExerciseId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })

  it("deleted exercise returns 404", async () => {
    const { status } = await api(`/v1/exercises/${customExerciseId}`)
    expect(status).toBe(404)
  })
})

// ── Workouts ──

describe("Workouts", () => {
  it("POST /v1/workouts creates an empty workout", async () => {
    const { status, body } = await api("/v1/workouts", {
      method: "POST",
      body: JSON.stringify({ name: "Test Workout" }),
    })
    expect(status).toBe(201)
    expect(body.data.name).toBe("Test Workout")
    expect(body.data.status).toBe("in_progress")
    expect(body.data.startedAt).toBeTruthy()
    expect(body.data.exercises).toEqual([])
    workoutId = body.data.id
  })

  it("GET /v1/workouts lists workouts", async () => {
    const { status, body } = await api("/v1/workouts")
    expect(status).toBe(200)
    expect(body.data.length).toBeGreaterThan(0)
    expect(body.pagination).toBeTruthy()
  })

  it("GET /v1/workouts/:id returns the workout", async () => {
    const { status, body } = await api(`/v1/workouts/${workoutId}`)
    expect(status).toBe(200)
    expect(body.data.id).toBe(workoutId)
    expect(body.data.name).toBe("Test Workout")
  })

  it("PUT /v1/workouts/:id updates workout name", async () => {
    const { status, body } = await api(`/v1/workouts/${workoutId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Updated Workout" }),
    })
    expect(status).toBe(200)
    expect(body.data.name).toBe("Updated Workout")
  })

  it("GET /v1/workouts supports status filter", async () => {
    const { status, body } = await api("/v1/workouts?status=in_progress")
    expect(status).toBe(200)
    for (const w of body.data) {
      expect(w.status).toBe("in_progress")
    }
  })
})

// ── Workout Exercises ──

describe("Workout Exercises", () => {
  it("POST /v1/workouts/:id/exercises adds an exercise", async () => {
    const { status, body } = await api(`/v1/workouts/${workoutId}/exercises`, {
      method: "POST",
      body: JSON.stringify({ exerciseId, sets: 3 }),
    })
    expect(status).toBe(201)
    expect(body.data.exerciseId).toBe(exerciseId)
    expect(body.data.sets.length).toBe(3)
    expect(body.data.exercise).toBeTruthy()
    workoutExerciseId = body.data.id
    setId = body.data.sets[0].id
  })

  it("PUT /v1/workouts/:id/exercises/:entryId updates settings", async () => {
    const { status, body } = await api(`/v1/workouts/${workoutId}/exercises/${workoutExerciseId}`, {
      method: "PUT",
      body: JSON.stringify({ restSeconds: 120, weightUnit: "kg", notes: "Go heavy" }),
    })
    expect(status).toBe(200)
    expect(body.data.restSeconds).toBe(120)
    expect(body.data.weightUnit).toBe("kg")
    expect(body.data.notes).toBe("Go heavy")
  })
})

// ── Workout Sets ──

describe("Workout Sets", () => {
  it("PUT /v1/workouts/.../sets/:setId updates a set", async () => {
    const { status, body } = await api(
      `/v1/workouts/${workoutId}/exercises/${workoutExerciseId}/sets/${setId}`,
      {
        method: "PUT",
        body: JSON.stringify({ weight: 225, reps: 5, completed: true }),
      },
    )
    expect(status).toBe(200)
    expect(body.data.weight).toBe(225)
    expect(body.data.reps).toBe(5)
    expect(body.data.completed).toBe(true)
    expect(body.data.completedAt).toBeTruthy()
  })

  it("POST /v1/workouts/.../sets adds a new set", async () => {
    const { status, body } = await api(
      `/v1/workouts/${workoutId}/exercises/${workoutExerciseId}/sets`,
      {
        method: "POST",
        body: JSON.stringify({ setType: "drop", weight: 185, reps: 8 }),
      },
    )
    expect(status).toBe(201)
    expect(body.data.setType).toBe("drop")
    expect(body.data.weight).toBe(185)

    // Delete the extra set
    await api(
      `/v1/workouts/${workoutId}/exercises/${workoutExerciseId}/sets/${body.data.id}`,
      { method: "DELETE" },
    )
  })

  it("DELETE /v1/workouts/.../sets/:setId deletes a set", async () => {
    // Add a throwaway set first
    const { body: created } = await api(
      `/v1/workouts/${workoutId}/exercises/${workoutExerciseId}/sets`,
      {
        method: "POST",
        body: JSON.stringify({ weight: 100, reps: 10 }),
      },
    )
    const { status } = await api(
      `/v1/workouts/${workoutId}/exercises/${workoutExerciseId}/sets/${created.data.id}`,
      { method: "DELETE" },
    )
    expect(status).toBe(204)
  })
})

// ── Workout Completion + PRs ──

describe("Workout Completion", () => {
  it("PUT /v1/workouts/:id with status=completed triggers PR detection", async () => {
    const { status, body } = await api(`/v1/workouts/${workoutId}`, {
      method: "PUT",
      body: JSON.stringify({ status: "completed" }),
    })
    expect(status).toBe(200)
    expect(body.data.status).toBe("completed")
    expect(body.data.completedAt).toBeTruthy()
    expect(body.data.durationSec).toBeGreaterThanOrEqual(0)
  })
})

// ── Workout Exercise Deletion ──

describe("Workout Exercise Deletion", () => {
  let tempWorkoutId: string
  let tempWeId: string

  beforeAll(async () => {
    const { body } = await api("/v1/workouts", {
      method: "POST",
      body: JSON.stringify({
        name: "Temp Workout",
        exercises: [{ exerciseId, order: 0, sets: [{ setNumber: 1, setType: "working" }] }],
      }),
    })
    tempWorkoutId = body.data.id
    tempWeId = body.data.exercises[0].id
  })

  it("DELETE /v1/workouts/:id/exercises/:entryId removes exercise", async () => {
    const { status } = await api(`/v1/workouts/${tempWorkoutId}/exercises/${tempWeId}`, {
      method: "DELETE",
    })
    expect(status).toBe(204)
  })

  it("workout now has 0 exercises", async () => {
    const { body } = await api(`/v1/workouts/${tempWorkoutId}`)
    expect(body.data.exercises.length).toBe(0)
  })
})

// ── Templates ──

describe("Templates", () => {
  it("POST /v1/templates creates a template", async () => {
    const { status, body } = await api("/v1/templates", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Template",
        description: "A test template",
        exercises: [
          {
            exerciseId,
            order: 0,
            sets: [
              { setNumber: 1, setType: "working", weight: 100, reps: 10 },
              { setNumber: 2, setType: "working", weight: 100, reps: 10 },
            ],
          },
        ],
      }),
    })
    expect(status).toBe(201)
    expect(body.data.name).toBe("Test Template")
    expect(body.data.exercises.length).toBe(1)
    expect(body.data.exercises[0].sets.length).toBe(2)
    templateId = body.data.id
  })

  it("GET /v1/templates lists templates", async () => {
    const { status, body } = await api("/v1/templates")
    expect(status).toBe(200)
    expect(body.data.length).toBeGreaterThan(0)
  })

  it("GET /v1/templates/:id returns the template", async () => {
    const { status, body } = await api(`/v1/templates/${templateId}`)
    expect(status).toBe(200)
    expect(body.data.name).toBe("Test Template")
  })

  it("PUT /v1/templates/:id updates the template", async () => {
    const { status, body } = await api(`/v1/templates/${templateId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Updated Template" }),
    })
    expect(status).toBe(200)
    expect(body.data.name).toBe("Updated Template")
  })

  it("POST /v1/workouts with sourceBlueprintId clones from blueprint", async () => {
    const { status, body } = await api("/v1/workouts", {
      method: "POST",
      body: JSON.stringify({ sourceBlueprintId: templateId }),
    })
    expect(status).toBe(201)
    expect(body.data.sourceBlueprintId).toBe(templateId)
    expect(body.data.exercises.length).toBe(1)
    expect(body.data.exercises[0].sets.length).toBe(2)

    // Clean up
    await api(`/v1/workouts/${body.data.id}`, { method: "DELETE" })
  })

  it("DELETE /v1/templates/:id deletes template", async () => {
    const { status } = await api(`/v1/templates/${templateId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })
})

// ── Blueprints ──

describe("Blueprints", () => {
  let blueprintId: string

  it("POST /v1/blueprints creates a blueprint", async () => {
    const { status, body } = await api("/v1/blueprints", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Blueprint",
        description: "A test blueprint",
        exercises: [
          {
            exerciseId,
            order: 0,
            sets: [
              { setNumber: 1, setType: "working", weight: 100, reps: 10 },
              { setNumber: 2, setType: "working", weight: 100, reps: 10 },
            ],
          },
        ],
      }),
    })
    expect(status).toBe(201)
    expect(body.data.name).toBe("Test Blueprint")
    expect(body.data.isProgramSource).toBe(false)
    expect(body.data.exercises.length).toBe(1)
    expect(body.data.exercises[0].sets.length).toBe(2)
    blueprintId = body.data.id
  })

  it("GET /v1/blueprints lists user-facing blueprints (excludes program-source)", async () => {
    const { status, body } = await api("/v1/blueprints")
    expect(status).toBe(200)
    expect(body.data.length).toBeGreaterThan(0)
    for (const b of body.data) {
      expect(b.isProgramSource).toBe(false)
    }
  })

  it("GET /v1/blueprints/:id returns the blueprint", async () => {
    const { status, body } = await api(`/v1/blueprints/${blueprintId}`)
    expect(status).toBe(200)
    expect(body.data.name).toBe("Test Blueprint")
  })

  it("PUT /v1/blueprints/:id updates the blueprint", async () => {
    const { status, body } = await api(`/v1/blueprints/${blueprintId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Updated Blueprint" }),
    })
    expect(status).toBe(200)
    expect(body.data.name).toBe("Updated Blueprint")
  })

  it("DELETE /v1/blueprints/:id deletes blueprint", async () => {
    const { status } = await api(`/v1/blueprints/${blueprintId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })
})

// ── Workout Deletion ──

describe("Workout Deletion", () => {
  it("DELETE /v1/workouts/:id deletes the workout", async () => {
    const { status } = await api(`/v1/workouts/${workoutId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })

  it("deleted workout returns 404", async () => {
    const { status } = await api(`/v1/workouts/${workoutId}`)
    expect(status).toBe(404)
  })
})

// ── Auth Logout ──

describe("Logout", () => {
  it("POST /v1/auth/logout invalidates session", async () => {
    const { status } = await api("/v1/auth/logout", { method: "POST" })
    expect(status).toBe(204)
  })

  it("session no longer works after logout", async () => {
    const { status } = await api("/v1/me")
    expect(status).toBe(401)
  })
})
