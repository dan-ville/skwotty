import { Hono } from "hono"
import { eq, and, isNull } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { apiKeys } from "../db/schema"
import { success, error, noContent } from "../lib/response"

export const keysRoutes = new Hono<AppEnv>()

async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

function generateApiKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
  return `sk_${hex}`
}

keysRoutes.post("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json<{ name?: string }>()
  const name = body.name?.trim()

  if (!name) {
    return error(c, "validation_error", "name is required", 400)
  }

  const rawKey = generateApiKey()
  const keyHash = await sha256(rawKey)
  const keyPrefix = rawKey.slice(0, 7) + "..."
  const id = crypto.randomUUID()

  await db.insert(apiKeys).values({ id, userId, name, keyHash, keyPrefix })

  return success(c, { id, name, key: rawKey, keyPrefix, createdAt: new Date().toISOString() }, 201)
})

keysRoutes.get("/", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .orderBy(apiKeys.createdAt)

  return success(c, rows)
})

keysRoutes.delete("/:id", async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const keyId = c.req.param("id")

  const [row] = await db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .limit(1)

  if (!row) {
    return error(c, "not_found", "API key not found", 404)
  }

  await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, keyId))
  return noContent(c)
})
