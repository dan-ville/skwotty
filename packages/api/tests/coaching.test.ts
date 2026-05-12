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
})
