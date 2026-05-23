import { createMiddleware } from "hono/factory"
import { eq, and, gt, isNull, or } from "drizzle-orm"
import type { ApiKeyScope } from "@skwotty/core"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { apiKeys, sessions } from "../db/schema"
import { error } from "../lib/response"

async function sha256(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hash = await crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header("Authorization")
  if (!header?.startsWith("Bearer ")) {
    return error(c, "unauthorized", "Missing Authorization header", 401)
  }

  const token = header.slice(7)
  const db = createDb(c.env.DATABASE_URL)
  const now = new Date()

  if (token.startsWith("sk_")) {
    const keyHash = await sha256(token)
    const [row] = await db
      .select({
        id: apiKeys.id,
        userId: apiKeys.userId,
        scopes: apiKeys.scopes,
        expiresAt: apiKeys.expiresAt,
      })
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.keyHash, keyHash),
          isNull(apiKeys.revokedAt),
          or(isNull(apiKeys.expiresAt), gt(apiKeys.expiresAt, now)),
        ),
      )
      .limit(1)

    if (!row) {
      return error(c, "unauthorized", "Invalid or expired API key", 401)
    }

    c.set("userId", row.userId)
    c.set("apiKeyId", row.id)
    // NULL scopes => legacy key with full access. New keys always set this.
    c.set("scopes", row.scopes ?? null)

    c.executionCtx.waitUntil(
      db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, row.id)),
    )
  } else {
    const [session] = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.id, token), gt(sessions.expiresAt, now)))
      .limit(1)

    if (!session) {
      return error(c, "unauthorized", "Invalid session token", 401)
    }

    c.set("userId", session.userId)
    c.set("apiKeyId", null)
    // Sessions are full-power.
    c.set("scopes", null)
  }

  await next()
})

// Per-route scope gate. Session tokens and legacy keys (scopes=null) bypass.
// Usage: routeGroup.use("*", requireScope("workouts:write")) or per-handler.
export function requireScope(scope: ApiKeyScope) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const scopes = c.get("scopes")
    if (scopes === null || scopes === undefined) {
      // null = session or legacy key, allow.
      return next()
    }
    if (!scopes.includes(scope)) {
      return error(c, "forbidden", `Missing required scope: ${scope}`, 403)
    }
    return next()
  })
}
