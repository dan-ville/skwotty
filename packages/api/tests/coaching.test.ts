import { describe, it, expect } from "vitest"

const BASE_URL = process.env.API_BASE_URL || "http://localhost:8787"
const sessionId = process.env.TEST_SESSION_ID || ""
const sessionId2 = process.env.TEST_SESSION_ID_2 || sessionId  // optional second user for claim flow

async function api(path: string, init?: RequestInit, session = sessionId) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${session}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
  })
  const body = res.status === 204 ? null : await res.json()
  return { status: res.status, body }
}

describe("/v1/coaching invites · public lookup + claim", () => {
  it("GET /v1/coaching-public/invites/:token returns coach info (no auth)", async () => {
    if (!sessionId) return  // no auth fixture available
    const created = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `claim+${Date.now()}@example.com` }),
    })
    if (created.status !== 201) return
    const token = created.body.data.invite.token

    const res = await fetch(`${BASE_URL}/v1/coaching-public/invites/${token}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coach.email).toBeTruthy()
    expect(body.data.invite.token).toBe(token)
  })

  it("GET /v1/coaching-public/invites/:token returns 404 for unknown token", async () => {
    if (!sessionId) return  // no test env configured — skip
    const res = await fetch(`${BASE_URL}/v1/coaching-public/invites/this-token-does-not-exist`)
    expect(res.status).toBe(404)
  })

  it("POST /v1/coaching/invites/:token/claim creates coach_client + empty program", async () => {
    if (!sessionId || !sessionId2 || sessionId2 === sessionId) return  // needs two distinct users
    const created = await api("/v1/coaching/invites", {
      method: "POST",
      body: JSON.stringify({ email: `claim2+${Date.now()}@example.com` }),
    })
    if (created.status !== 201) return
    const token = created.body.data.invite.token

    const res = await fetch(`${BASE_URL}/v1/coaching/invites/${token}/claim`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionId2}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coachClient).toBeTruthy()
    expect(body.data.program).toBeTruthy()
    expect(body.data.program.status).toBe("active")
  })

  it("POST /v1/coaching/invites/:token/claim rejects unknown token with 404", async () => {
    if (!sessionId) return
    const { status } = await api("/v1/coaching/invites/does-not-exist/claim", { method: "POST" })
    expect(status).toBe(404)
  })
})

describe("/v1/coaching coach-client roster", () => {
  it("GET /v1/coaching/clients returns roster + KPIs", async () => {
    if (!sessionId) return
    const { status, body } = await api("/v1/coaching/clients")
    expect(status).toBe(200)
    expect(body.data.clients).toBeInstanceOf(Array)
    if (body.data.clients.length > 0) {
      const first = body.data.clients[0]
      expect(first.client.id).toBeTruthy()
      expect(first.kpis.weeklyCompletion).toBeDefined()
      expect(first.kpis.adherence).toBeDefined()
      expect(first.kpis.prs).toBeDefined()
      expect(first.kpis.avgRpe).toBeDefined()
    }
  })

  it("GET /v1/coaching/clients/:clientId returns full detail", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const { status, body } = await api(`/v1/coaching/clients/${clientId}`)
    expect(status).toBe(200)
    expect(body.data.client.id).toBe(clientId)
    expect(body.data.kpis).toBeTruthy()
  })

  it("GET /v1/coaching/clients/:clientId returns 404/403 for non-existent client", async () => {
    if (!sessionId) return
    const { status } = await api("/v1/coaching/clients/non-existent-client-id")
    expect([403, 404]).toContain(status)
  })

  it("updates client notes via PUT /clients/:clientId/notes", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const notes = "Working on squat technique this block"
    const { status, body } = await api(`/v1/coaching/clients/${clientId}/notes`, {
      method: "PUT",
      body: JSON.stringify({ notes }),
    })
    expect(status).toBe(200)
    expect(body.data.coachClient.notes).toBe(notes)
  })

  it("returns history for a client via GET /clients/:clientId/history", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const { status, body } = await api(`/v1/coaching/clients/${clientId}/history`)
    expect(status).toBe(200)
    expect(Array.isArray(body.data.history)).toBe(true)
  })
})

describe("/v1/coaching program workouts · CRUD", () => {
  let programId: string
  let createdId: string

  it("GET /programs/:id/workouts returns the list within a range", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    if (detail.status !== 200) return
    programId = detail.body.data.program.id

    const { status, body } = await api(`/v1/coaching/programs/${programId}/workouts?fromWeek=1&toWeek=8`)
    expect(status).toBe(200)
    expect(body.data.workouts).toBeInstanceOf(Array)
  })

  it("POST /programs/:id/workouts creates a program workout + source blueprint", async () => {
    if (!programId) return
    const { status, body } = await api(`/v1/coaching/programs/${programId}/workouts`, {
      method: "POST",
      body: JSON.stringify({
        weekNumber: 1,
        dayOfWeek: 1,
        name: "Push A",
        workoutType: "strength",
        notes: "Focus on form",
        exercises: [],
      }),
    })
    expect(status).toBe(201)
    expect(body.data.programWorkout.name).toBe("Push A")
    expect(body.data.programWorkout.sourceBlueprintId).toBeTruthy()
    createdId = body.data.programWorkout.id
  })

  it("PUT /program-workouts/:id updates", async () => {
    if (!createdId) return
    const { status, body } = await api(`/v1/coaching/program-workouts/${createdId}`, {
      method: "PUT",
      body: JSON.stringify({ name: "Push A (updated)", workoutType: "strength" }),
    })
    expect(status).toBe(200)
    expect(body.data.programWorkout.name).toBe("Push A (updated)")
  })

  it("DELETE /program-workouts/:id removes it and its source blueprint", async () => {
    if (!createdId) return
    const { status } = await api(`/v1/coaching/program-workouts/${createdId}`, { method: "DELETE" })
    expect(status).toBe(204)
  })
})

describe("/v1/coaching program workouts · copy + start", () => {
  it("POST /program-workouts/:id/copy duplicates the workout to a target day", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    if (detail.status !== 200) return
    const programId = detail.body.data.program.id

    const created = await api(`/v1/coaching/programs/${programId}/workouts`, {
      method: "POST",
      body: JSON.stringify({ weekNumber: 1, dayOfWeek: 1, name: "Source", workoutType: "strength", exercises: [] }),
    })
    if (created.status !== 201) return
    const srcId = created.body.data.programWorkout.id
    const srcSourceBlueprintId = created.body.data.programWorkout.sourceBlueprintId

    const { status, body } = await api(`/v1/coaching/program-workouts/${srcId}/copy`, {
      method: "POST",
      body: JSON.stringify({ targetWeekNumber: 1, targetDayOfWeek: 3, applyAcrossAllWeeks: false }),
    })
    expect(status).toBe(201)
    expect(body.data.copies).toHaveLength(1)
    expect(body.data.copies[0].dayOfWeek).toBe(3)
    expect(body.data.copies[0].sourceBlueprintId).not.toBe(srcSourceBlueprintId)
  })

  it("POST /program-workouts/:id/start clones into an in_progress client workout", async () => {
    const clientToken = process.env.TEST_SESSION_ID_2 || sessionId
    if (!clientToken) return

    const res = await fetch(`${BASE_URL}/v1/coaching/my-coach`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    if (res.status !== 200) return  // route exists in T16, this just guards
    const my = await res.json().catch(() => null)
    const todayPw = my?.data?.today?.id
    if (!todayPw) return

    const start = await fetch(`${BASE_URL}/v1/coaching/program-workouts/${todayPw}/start`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    expect([200, 201]).toContain(start.status)
    const body = await start.json()
    expect(body.data.workout.id).toBeTruthy()
    expect(body.data.workout.programWorkoutId).toBe(todayPw)
    expect(body.data.workout.status).toBe("in_progress")
  })
})

describe("/v1/coaching client-side endpoints", () => {
  it("GET /v1/coaching/my-coach returns the active relationship + today's workout", async () => {
    const clientToken = process.env.TEST_SESSION_ID_2 || sessionId
    if (!clientToken) return
    const res = await fetch(`${BASE_URL}/v1/coaching/my-coach`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    })
    if (res.status === 404) return  // no relationship for this user — skip
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.coach).toBeTruthy()
    expect(body.data.coachClient).toBeTruthy()
    expect(body.data.thisWeek).toBeInstanceOf(Array)
    expect(body.data.recentActivity).toBeInstanceOf(Array)
  })

  it("GET /v1/coaching/program-workouts/:id/history returns deviation diffs", async () => {
    if (!sessionId) return
    const list = await api("/v1/coaching/clients")
    if (list.body?.data?.clients?.length === 0) return
    const clientId = list.body.data.clients[0].client.id
    const detail = await api(`/v1/coaching/clients/${clientId}/program`)
    if (detail.status !== 200) return
    const programId = detail.body.data.program.id
    const ws = await api(`/v1/coaching/programs/${programId}/workouts?fromWeek=1&toWeek=8`)
    if (ws.body?.data?.workouts?.length === 0) return
    const pwId = ws.body.data.workouts[0].id

    const { status, body } = await api(`/v1/coaching/program-workouts/${pwId}/history`)
    expect(status).toBe(200)
    expect(body.data.history).toBeInstanceOf(Array)
  })
})
