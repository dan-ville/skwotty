-- Scoped + expiring API keys. Existing keys have NULL scopes => treated as
-- legacy "all access" by the auth middleware so this is backwards-compatible.
ALTER TABLE "api_keys" ADD COLUMN "scopes" jsonb;
ALTER TABLE "api_keys" ADD COLUMN "expires_at" timestamp with time zone;

-- Soft-delete columns. Reads filter on deletedAt IS NULL; DELETE handlers now
-- set deletedAt instead of removing rows. A separate purge job hard-deletes
-- after a retention window.
ALTER TABLE "workouts" ADD COLUMN "deleted_at" timestamp with time zone;
ALTER TABLE "workout_blueprints" ADD COLUMN "deleted_at" timestamp with time zone;
ALTER TABLE "exercises" ADD COLUMN "deleted_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "idx_workouts_deleted" ON "workouts" ("deleted_at");
CREATE INDEX IF NOT EXISTS "idx_blueprints_deleted" ON "workout_blueprints" ("deleted_at");
CREATE INDEX IF NOT EXISTS "idx_exercises_deleted" ON "exercises" ("deleted_at");

-- Append-only audit trail for sensitive actions.
CREATE TABLE IF NOT EXISTS "audit_log" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "api_key_id" text,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text,
  "metadata" jsonb,
  "ip_address" text,
  "user_agent" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_audit_user_created" ON "audit_log" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_audit_entity" ON "audit_log" ("entity_type", "entity_id");
