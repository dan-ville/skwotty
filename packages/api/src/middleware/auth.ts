import { createMiddleware } from "hono/factory"
import { eq, and, gt, isNull } from "drizzle-orm"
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

  if (token.startsWith("sk_")) {
    const keyHash = await sha256(token)
    const [row] = await db
      .select({ id: apiKeys.id, userId: apiKeys.userId })
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
      .limit(1)

    if (!row) {
      return error(c, "unauthorized", "Invalid API key", 401)
    }

    c.set("userId", row.userId)

    c.executionCtx.waitUntil(
      db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id)),
    )
  } else {
    const [session] = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.id, token), gt(sessions.expiresAt, new Date())))
      .limit(1)

    if (!session) {
      return error(c, "unauthorized", "Invalid session token", 401)
    }

    c.set("userId", session.userId)
  }

  await next()
})
