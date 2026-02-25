import { Hono } from "hono"
import type { Bindings } from "../index"

export const shareRoutes = new Hono<{ Bindings: Bindings }>()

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

// Create a shared workout link (auth required)
shareRoutes.post("/create", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const { workoutData } = await c.req.json<{ workoutData: any }>()
  if (!workoutData) return c.json({ error: "workoutData is required" }, 400)

  const id = crypto.randomUUID()
  const token = crypto.randomUUID().replace(/-/g, "").slice(0, 12)

  await c.env.DB.prepare(
    "INSERT INTO shared_workouts (id, user_id, token, workout_data) VALUES (?, ?, ?, ?)",
  )
    .bind(id, user.userId, token, JSON.stringify(workoutData))
    .run()

  return c.json({ token })
})

// Get a shared workout (public — no auth)
shareRoutes.get("/:token", async (c) => {
  const token = c.req.param("token")

  const row = await c.env.DB.prepare(
    "SELECT workout_data, view_count FROM shared_workouts WHERE token = ? AND (expires_at IS NULL OR expires_at > datetime('now'))",
  )
    .bind(token)
    .first<{ workout_data: string; view_count: number }>()

  if (!row) return c.json({ error: "Not found or expired" }, 404)

  // Increment view count
  await c.env.DB.prepare(
    "UPDATE shared_workouts SET view_count = view_count + 1 WHERE token = ?",
  )
    .bind(token)
    .run()

  return c.json({ workoutData: JSON.parse(row.workout_data) })
})
