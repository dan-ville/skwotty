import type { Context } from "hono"
import type { AppEnv } from "../types"
import type { createDb } from "../db/connection"
import { auditLog } from "../db/schema"

export type AuditAction =
  | "workout.create" | "workout.update" | "workout.delete"
  | "workout.complete"
  | "exercise.create" | "exercise.update" | "exercise.delete"
  | "template.create" | "template.update" | "template.delete"
  | "blueprint.create" | "blueprint.update" | "blueprint.delete"
  | "media.upload" | "media.delete"
  | "key.create" | "key.revoke"
  | "user.update"

// Fire-and-forget audit write. Failures are swallowed so they never block
// the user's request — audit gaps are preferable to user-facing 500s.
// Caller passes an already-created `db` so we don't open a second connection.
export function logAudit(
  c: Context<AppEnv>,
  db: ReturnType<typeof createDb>,
  action: AuditAction,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>,
): void {
  const userId = c.get("userId")
  const apiKeyId = c.get("apiKeyId")
  const ip =
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
    null
  const userAgent = c.req.header("User-Agent") || null

  const insert = db
    .insert(auditLog)
    .values({
      id: crypto.randomUUID(),
      userId,
      apiKeyId,
      action,
      entityType,
      entityId,
      metadata: metadata ?? null,
      ipAddress: ip,
      userAgent,
    })
    .then(() => undefined)
    .catch((err) => {
      console.error("Failed to write audit log:", err)
    })

  c.executionCtx.waitUntil(insert)
}
