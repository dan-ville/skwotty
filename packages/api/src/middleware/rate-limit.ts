import { createMiddleware } from "hono/factory"
import type { AppEnv } from "../types"
import { error } from "../lib/response"

// Fallback in-memory limiter for local dev when the Cloudflare binding is absent.
// Bounded so a single isolate can't grow unboundedly: when the map fills, we drop
// the oldest entry on insert.
const MAX_KEYS = 10_000
const fallbackWindows = new Map<string, { count: number; resetAt: number }>()

function inMemoryCheck(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  let entry = fallbackWindows.get(key)
  if (!entry || now >= entry.resetAt) {
    if (fallbackWindows.size >= MAX_KEYS) {
      const oldest = fallbackWindows.keys().next().value
      if (oldest !== undefined) fallbackWindows.delete(oldest)
    }
    entry = { count: 0, resetAt: now + windowMs }
    fallbackWindows.set(key, entry)
  }
  entry.count++
  return entry.count <= limit
}

// 100 req/min per authenticated user. Runs after authMiddleware.
export const rateLimitMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const userId = c.get("userId")
  const limiter = c.env.RATE_LIMITER

  let allowed: boolean
  if (limiter) {
    const result = await limiter.limit({ key: userId })
    allowed = result.success
  } else {
    allowed = inMemoryCheck(`user:${userId}`, 100, 60_000)
  }

  if (!allowed) {
    c.header("Retry-After", "60")
    return error(c, "rate_limited", "Too many requests", 429)
  }

  await next()
})

// IP-based limiter for unauthenticated endpoints (signup/login/google).
// Stricter than the authenticated limiter to deter credential stuffing.
// CF-Connecting-IP is set by Cloudflare on every Worker request.
export const authRateLimitMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const ip =
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  const limiter = c.env.AUTH_RATE_LIMITER

  let allowed: boolean
  if (limiter) {
    const result = await limiter.limit({ key: ip })
    allowed = result.success
  } else {
    allowed = inMemoryCheck(`auth:${ip}`, 10, 60_000)
  }

  if (!allowed) {
    c.header("Retry-After", "60")
    return error(c, "rate_limited", "Too many authentication attempts", 429)
  }

  await next()
})
