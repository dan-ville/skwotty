import { Hono } from "hono"
import { eq, desc } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { auditLog } from "../db/schema"
import { paginated, parsePagination } from "../lib/response"
import { requireScope } from "../middleware/auth"

export const auditRoutes = new Hono<AppEnv>()

// GET /v1/audit-log — read-only access to the caller's audit trail.
// Useful for confirming what an automation has actually been doing on your behalf.
auditRoutes.get("/", requireScope("audit:read"), async (c) => {
  const userId = c.get("userId")
  const db = createDb(c.env.DATABASE_URL)
  const { limit, offset } = parsePagination(c)

  const allRows = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .orderBy(desc(auditLog.createdAt))

  const total = allRows.length
  const page = allRows.slice(offset, offset + limit)
  return paginated(c, page, total, limit, offset)
})
