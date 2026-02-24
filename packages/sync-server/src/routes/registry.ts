import { Hono } from "hono"
import type { Bindings } from "../index"

export const registryRoutes = new Hono<{ Bindings: Bindings }>()

// Helper: validate session (optional — only needed for publishing)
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

// List all plugins (public, no auth required)
registryRoutes.get("/plugins", async (c) => {
  const search = c.req.query("search")
  const sort = c.req.query("sort") ?? "downloads"

  let sql = `SELECT id, name, author, description, version, download_url, min_app_version, icon_url, homepage_url, downloads, created_at, updated_at FROM plugins`

  if (search) {
    sql += ` WHERE name LIKE '%${search.replace(/'/g, "''")}%' OR description LIKE '%${search.replace(/'/g, "''")}%'`
  }

  if (sort === "newest") {
    sql += ` ORDER BY created_at DESC`
  } else if (sort === "name") {
    sql += ` ORDER BY name ASC`
  } else {
    sql += ` ORDER BY downloads DESC`
  }

  sql += ` LIMIT 100`

  const result = await c.env.DB.prepare(sql).all()
  return c.json({ plugins: result.results })
})

// Get plugin by ID (public, no auth required)
registryRoutes.get("/plugins/:id", async (c) => {
  const id = c.req.param("id")
  const plugin = await c.env.DB.prepare(
    `SELECT id, name, author, description, version, download_url, min_app_version, icon_url, homepage_url, downloads, created_at, updated_at FROM plugins WHERE id = ?`,
  )
    .bind(id)
    .first()

  if (!plugin) return c.json({ error: "Plugin not found" }, 404)
  return c.json({ plugin })
})

// Track download (public, no auth required)
registryRoutes.post("/plugins/:id/download", async (c) => {
  const id = c.req.param("id")
  await c.env.DB.prepare(`UPDATE plugins SET downloads = downloads + 1 WHERE id = ?`)
    .bind(id)
    .run()
  return c.json({ ok: true })
})

// Publish or update a plugin (auth required)
registryRoutes.post("/plugins", async (c) => {
  const user = await getUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)

  const { name, description, version, downloadUrl, minAppVersion, iconUrl, homepageUrl } =
    await c.req.json<{
      name: string
      description: string
      version: string
      downloadUrl: string
      minAppVersion?: string
      iconUrl?: string
      homepageUrl?: string
    }>()

  if (!name || !version || !downloadUrl) {
    return c.json({ error: "name, version, and downloadUrl are required" }, 400)
  }

  // Check if plugin exists
  const existing = await c.env.DB.prepare("SELECT id, published_by FROM plugins WHERE name = ?")
    .bind(name)
    .first<{ id: string; published_by: string }>()

  if (existing) {
    // Only the original publisher can update
    if (existing.published_by !== user.userId) {
      return c.json({ error: "Not authorized to update this plugin" }, 403)
    }

    await c.env.DB.prepare(
      `UPDATE plugins SET description = ?, version = ?, download_url = ?, min_app_version = ?, icon_url = ?, homepage_url = ?, updated_at = datetime('now') WHERE id = ?`,
    )
      .bind(
        description || "",
        version,
        downloadUrl,
        minAppVersion || "0.1.0",
        iconUrl || null,
        homepageUrl || null,
        existing.id,
      )
      .run()

    return c.json({ id: existing.id, updated: true })
  }

  // Create new plugin
  const id = crypto.randomUUID()
  await c.env.DB.prepare(
    `INSERT INTO plugins (id, name, author, description, version, download_url, min_app_version, icon_url, homepage_url, published_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      name,
      user.userId,
      description || "",
      version,
      downloadUrl,
      minAppVersion || "0.1.0",
      iconUrl || null,
      homepageUrl || null,
      user.userId,
    )
    .run()

  return c.json({ id, created: true })
})
