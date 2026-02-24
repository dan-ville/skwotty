import { Hono } from "hono"
import type { Bindings } from "../index"

export const mediaRoutes = new Hono<{ Bindings: Bindings }>()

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

// Upload media file to R2
mediaRoutes.put("/upload/:filename", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const filename = c.req.param("filename")
  const key = `${user.userId}/${filename}`
  const body = await c.req.arrayBuffer()

  await c.env.MEDIA_BUCKET.put(key, body, {
    httpMetadata: {
      contentType: c.req.header("Content-Type") ?? "application/octet-stream",
    },
  })

  return c.json({ key, size: body.byteLength })
})

// Download media file from R2
mediaRoutes.get("/download/:filename", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const filename = c.req.param("filename")
  const key = `${user.userId}/${filename}`
  const object = await c.env.MEDIA_BUCKET.get(key)

  if (!object) return c.json({ error: "Not found" }, 404)

  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Content-Length": String(object.size),
    },
  })
})

// List user's media files
mediaRoutes.get("/list", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const prefix = `${user.userId}/`
  const listed = await c.env.MEDIA_BUCKET.list({ prefix })

  return c.json({
    files: listed.objects.map((obj) => ({
      key: obj.key.replace(prefix, ""),
      size: obj.size,
      uploaded: obj.uploaded.toISOString(),
    })),
  })
})
