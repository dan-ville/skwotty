import type { Context } from "hono"
import type { AppEnv } from "../types"

type Ctx = Context<AppEnv>

export function success(c: Ctx, data: unknown, status: 200 | 201 = 200) {
  return c.json({ data }, status)
}

export function paginated(
  c: Ctx,
  data: unknown[],
  total: number,
  limit: number,
  offset: number,
) {
  return c.json({ data, pagination: { total, limit, offset } })
}

export function noContent(c: Ctx) {
  return c.body(null, 204)
}

export function error(
  c: Ctx,
  code: string,
  message: string,
  status: 400 | 401 | 403 | 404 | 409 | 410 | 429 | 500,
) {
  return c.json({ error: { code, message } }, status)
}

export function parsePagination(c: Ctx): { limit: number; offset: number } {
  const limit = Math.min(Math.max(parseInt(c.req.query("limit") ?? "50") || 50, 1), 100)
  const offset = Math.max(parseInt(c.req.query("offset") ?? "0") || 0, 0)
  return { limit, offset }
}
