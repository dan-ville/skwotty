import { Hono } from "hono"
import type { Bindings } from "../index"

export const syncRoutes = new Hono<{ Bindings: Bindings }>()

// Middleware: validate session
async function getUser(c: any): Promise<{ userId: string } | null> {
  const sessionId = c.req.header("Authorization")?.replace("Bearer ", "")
  if (!sessionId) return null
  const session = await c.env.DB.prepare(
    "SELECT user_id FROM sessions WHERE id = ? AND expires_at > datetime('now')",
  )
    .bind(sessionId)
    .first<{ user_id: string }>()
  return session ? { userId: session.user_id } : null
}

// Push changesets from client
syncRoutes.post("/push", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const { deviceId, changesets } = await c.req.json<{
    deviceId: string
    changesets: { id: string; data: string }[]
  }>()

  for (const cs of changesets) {
    await c.env.DB.prepare(
      "INSERT OR IGNORE INTO sync_changesets (id, user_id, device_id, data) VALUES (?, ?, ?, ?)",
    )
      .bind(cs.id, user.userId, deviceId, cs.data)
      .run()
  }

  return c.json({ ok: true, count: changesets.length })
})

// Pull changesets for client (from other devices)
syncRoutes.get("/pull", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const deviceId = c.req.query("deviceId")
  const since = c.req.query("since") ?? "1970-01-01T00:00:00Z"

  const result = await c.env.DB.prepare(
    `SELECT id, device_id, data, created_at FROM sync_changesets
     WHERE user_id = ? AND device_id != ? AND created_at > ?
     ORDER BY created_at ASC
     LIMIT 1000`,
  )
    .bind(user.userId, deviceId, since)
    .all<{ id: string; device_id: string; data: string; created_at: string }>()

  return c.json({ changesets: result.results })
})
