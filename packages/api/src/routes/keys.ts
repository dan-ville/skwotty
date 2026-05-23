import { Hono } from "hono"
import { eq, and, isNull } from "drizzle-orm"
import { API_KEY_SCOPES, DEFAULT_API_KEY_SCOPES, type ApiKeyScope } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { apiKeys } from "../db/schema"
import { success, error, noContent } from "../lib/response"
import { logAudit } from "../lib/audit"
import { requireScope } from "../middleware/auth"

export const keysRoutes = new Hono<AppEnv>()

const MAX_EXPIRES_IN_DAYS = 365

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

function validateScopes(input: unknown): ApiKeyScope[] | { error: string } {
  if (!Array.isArray(input)) return { error: "scopes must be an array of strings" }
  const allowed = new Set<string>(API_KEY_SCOPES)
  const invalid = input.filter((s) => typeof s !== "string" || !allowed.has(s))
  if (invalid.length > 0) {
    return { error: `Invalid scopes: ${invalid.join(", ")}` }
  }
  return [...new Set(input as string[])] as ApiKeyScope[]
}

keysRoutes.post("/", requireScope("keys:write"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const body = await c.req.json<{ name?: string; scopes?: unknown; expiresInDays?: number }>()
  const name = body.name?.trim()

  if (!name) {
    return error(c, "validation_error", "name is required", 400)
  }

  let scopes: ApiKeyScope[]
  if (body.scopes !== undefined) {
    const result = validateScopes(body.scopes)
    if ("error" in result) return error(c, "validation_error", result.error, 400)
    scopes = result
  } else {
    scopes = [...DEFAULT_API_KEY_SCOPES]
  }

  // Scope escalation guard: an API key cannot mint another key with scopes
  // it doesn't itself hold. Session tokens (callerScopes=null) bypass.
  const callerScopes = c.get("scopes")
  if (callerScopes !== null) {
    const callerSet = new Set(callerScopes)
    const escalation = scopes.filter((s) => !callerSet.has(s))
    if (escalation.length > 0) {
      return error(
        c,
        "forbidden",
        `Cannot grant scopes you don't hold: ${escalation.join(", ")}`,
        403,
      )
    }
  }

  let expiresAt: Date | null = null
  if (body.expiresInDays !== undefined) {
    const days = Number(body.expiresInDays)
    if (!Number.isFinite(days) || days <= 0 || days > MAX_EXPIRES_IN_DAYS) {
      return error(
        c,
        "validation_error",
        `expiresInDays must be between 1 and ${MAX_EXPIRES_IN_DAYS}`,
        400,
      )
    }
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  }

  const rawKey = generateApiKey()
  const keyHash = await sha256(rawKey)
  const keyPrefix = rawKey.slice(0, 7) + "..."
  const id = crypto.randomUUID()

  await db.insert(apiKeys).values({
    id,
    userId,
    name,
    keyHash,
    keyPrefix,
    scopes,
    expiresAt,
  })

  logAudit(c, db, "key.create", "api_key", id, { name, scopes, expiresAt })

  return success(
    c,
    {
      id,
      name,
      key: rawKey,
      keyPrefix,
      scopes,
      expiresAt: expiresAt?.toISOString() ?? null,
      createdAt: new Date().toISOString(),
    },
    201,
  )
})

keysRoutes.get("/", requireScope("keys:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)

  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      scopes: apiKeys.scopes,
      expiresAt: apiKeys.expiresAt,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .orderBy(apiKeys.createdAt)

  return success(c, rows)
})

keysRoutes.delete("/:id", requireScope("keys:delete"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const keyId = c.req.param("id")

  const [row] = await db
    .select({ id: apiKeys.id, name: apiKeys.name })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId), isNull(apiKeys.revokedAt)))
    .limit(1)

  if (!row) {
    return error(c, "not_found", "API key not found", 404)
  }

  await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, keyId))
  logAudit(c, db, "key.revoke", "api_key", keyId, { name: row.name })
  return noContent(c)
})
