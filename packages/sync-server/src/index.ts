import { Hono } from "hono"
import { cors } from "hono/cors"
import { authRoutes } from "./routes/auth"
import { syncRoutes } from "./routes/sync"
import { mediaRoutes } from "./routes/media"
import { registryRoutes } from "./routes/registry"
import { shareRoutes } from "./routes/share"

export type Bindings = {
  DB: D1Database
  MEDIA_BUCKET: R2Bucket
}

const app = new Hono<{ Bindings: Bindings }>()

app.use("*", cors())

app.route("/auth", authRoutes)
app.route("/sync", syncRoutes)
app.route("/media", mediaRoutes)
app.route("/registry", registryRoutes)
app.route("/share", shareRoutes)

app.get("/health", (c) => c.json({ ok: true }))

export default app
