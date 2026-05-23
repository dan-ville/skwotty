import { Hono } from "hono"
import { cors } from "hono/cors"
import { sentry } from "@sentry/hono/cloudflare"
import * as Sentry from "@sentry/cloudflare"
import type { AppEnv } from "./types"
import { authMiddleware } from "./middleware/auth"
import { rateLimitMiddleware, authRateLimitMiddleware } from "./middleware/rate-limit"
import { authRoutes } from "./routes/auth"
import { keysRoutes } from "./routes/keys"
import { workoutsRoutes } from "./routes/workouts"
import { exercisesRoutes } from "./routes/exercises"
import { templatesRoutes } from "./routes/templates"
import { blueprintsRoutes } from "./routes/blueprints"
import { userRoutes } from "./routes/user"
import { mediaRoutes } from "./routes/media"
import { feedbackRoutes } from "./routes/feedback"
import { coachingRoutes, coachingPublicRoutes } from "./routes/coaching"
import { auditRoutes } from "./routes/audit"
import { error } from "./lib/response"
import { createDb } from "./db/connection"
import { seedExercises } from "./db/seed"

const app = new Hono<AppEnv>()

app.use(
  sentry(app, (env) => ({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? "production",
    tracesSampleRate: 1.0,
    sendDefaultPii: true,
    enableLogs: true,
  })),
)

app.use("*", cors())

app.get("/health", (c) => c.json({ ok: true }))

// Seed endpoint (run once after deploy)
app.post("/seed", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const count = await seedExercises(db)
  return c.json({ seeded: count })
})

// Auth routes (no user auth required) — IP-rate-limited to deter credential
// stuffing. Falls back to a bounded in-memory limiter when AUTH_RATE_LIMITER
// binding is absent (e.g. local dev without ratelimit binding configured).
app.use("/v1/auth/*", authRateLimitMiddleware)
app.route("/v1/auth", authRoutes)

// Public coaching routes (invite landing lookup) — no user auth required
// but still IP-rate-limited.
app.use("/v1/coaching-public/*", authRateLimitMiddleware)
app.route("/v1/coaching-public", coachingPublicRoutes)

// All other /v1/* routes require auth + per-user rate limiting
app.use("/v1/*", authMiddleware)
app.use("/v1/*", rateLimitMiddleware)

app.route("/v1/keys", keysRoutes)
app.route("/v1/workouts", workoutsRoutes)
app.route("/v1/exercises", exercisesRoutes)
app.route("/v1/templates", templatesRoutes)
app.route("/v1/blueprints", blueprintsRoutes)
app.route("/v1/me", userRoutes)
app.route("/v1/media", mediaRoutes)
app.route("/v1/feedback", feedbackRoutes)
app.route("/v1/coaching", coachingRoutes)
app.route("/v1/audit-log", auditRoutes)

// Global error handler
app.onError((err, c) => {
  if (err.name === "ZodError") {
    const zodErr = err as any
    return error(c, "validation_error", zodErr.errors?.map((e: any) => e.message).join(", ") ?? err.message, 400)
  }
  Sentry.captureException(err, {
    tags: { route: c.req.path, method: c.req.method },
  })
  console.error("Unhandled error:", err)
  return error(c, "internal_error", "Internal server error", 500)
})

export default app
