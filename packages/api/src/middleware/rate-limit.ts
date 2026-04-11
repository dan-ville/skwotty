import { createMiddleware } from "hono/factory"
import type { AppEnv } from "../types"
import { error } from "../lib/response"

const WINDOW_MS = 60_000
const MAX_REQUESTS = 100

const windows = new Map<string, { count: number; resetAt: number }>()

export const rateLimitMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const userId = c.get("userId")
  const now = Date.now()

  let entry = windows.get(userId)
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + WINDOW_MS }
    windows.set(userId, entry)
  }

  entry.count++

  if (entry.count > MAX_REQUESTS) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
    c.header("Retry-After", String(retryAfter))
    return error(c, "rate_limited", "Too many requests", 429)
  }

  await next()
})
