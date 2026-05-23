import { Hono } from "hono"
import { eq, and } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { media } from "../db/schema"
import { success, error, noContent } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const mediaRoutes = new Hono<AppEnv>()

// PUT /v1/media/upload/:filename
mediaRoutes.put("/upload/:filename", requireScope("media:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const filename = c.req.param("filename")
  const r2Key = `${userId}/${filename}`

  const body = await c.req.arrayBuffer()
  await c.env.MEDIA_BUCKET.put(r2Key, body, {
    httpMetadata: { contentType: c.req.header("Content-Type") || "application/octet-stream" },
  })

  const id = crypto.randomUUID()
  await db.insert(media).values({
    id,
    userId,
    filename,
    path: r2Key,
    mimeType: c.req.header("Content-Type") || "application/octet-stream",
    entityType: c.req.query("entityType") || null,
    entityId: c.req.query("entityId") || null,
  })

  const [result] = await db.select().from(media).where(eq(media.id, id)).limit(1)
  logAudit(c, db, "media.upload", "media", id, { filename })
  return success(c, result, 201)
})

// GET /v1/media/download/:filename
mediaRoutes.get("/download/:filename", requireScope("media:read"), async (c) => {
  const userId = c.get("userId")
  const filename = c.req.param("filename")
  const r2Key = `${userId}/${filename}`

  const object = await c.env.MEDIA_BUCKET.get(r2Key)
  if (!object) return error(c, "not_found", "File not found", 404)

  const headers = new Headers()
  headers.set("Content-Type", object.httpMetadata?.contentType || "application/octet-stream")
  headers.set("Cache-Control", "public, max-age=31536000")

  return new Response(object.body, { headers })
})

// GET /v1/media
mediaRoutes.get("/", requireScope("media:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db.select().from(media).where(eq(media.userId, userId)).orderBy(media.createdAt)
  return success(c, rows)
})

// DELETE /v1/media/:id — hard delete (R2 object is removed too). Media has no
// soft-delete column today; future enhancement.
mediaRoutes.delete("/:id", requireScope("media:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const id = c.req.param("id")

  const [row] = await db.select().from(media).where(and(eq(media.id, id), eq(media.userId, userId))).limit(1)
  if (!row) return error(c, "not_found", "Media not found", 404)

  await c.env.MEDIA_BUCKET.delete(row.path)
  await db.delete(media).where(eq(media.id, id))
  logAudit(c, db, "media.delete", "media", id, { filename: row.filename })
  return noContent(c)
})
