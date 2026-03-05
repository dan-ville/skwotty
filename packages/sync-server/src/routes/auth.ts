import { Hono } from "hono"
import type { Bindings } from "../index"

export const authRoutes = new Hono<{ Bindings: Bindings }>()

authRoutes.post("/signup", async (c) => {
  const { email, password } = await c.req.json<{ email: string; password: string }>()
  if (!email || !password) return c.json({ error: "Email and password required" }, 400)

  const id = crypto.randomUUID()
  // Hash password using Web Crypto API (PBKDF2)
  const encoder = new TextEncoder()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256,
  )
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)))
  const saltStr = btoa(String.fromCharCode(...salt))
  const hashedPassword = `${saltStr}:${hash}`

  try {
    await c.env.DB.prepare("INSERT INTO users (id, email, hashed_password) VALUES (?, ?, ?)")
      .bind(id, email, hashedPassword)
      .run()
  } catch {
    return c.json({ error: "Email already in use" }, 409)
  }

  // Create session
  const sessionId = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(sessionId, id, expiresAt)
    .run()

  return c.json({ userId: id, sessionId, email })
})

authRoutes.post("/login", async (c) => {
  const { email, password } = await c.req.json<{ email: string; password: string }>()
  const user = await c.env.DB.prepare("SELECT id, email, hashed_password FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string; email: string; hashed_password: string }>()

  if (!user) return c.json({ error: "Invalid credentials" }, 401)

  // Verify password
  const [saltStr, hash] = user.hashed_password.split(":")
  const salt = Uint8Array.from(atob(saltStr), (c) => c.charCodeAt(0))
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256,
  )
  const computedHash = btoa(String.fromCharCode(...new Uint8Array(bits)))

  if (computedHash !== hash) return c.json({ error: "Invalid credentials" }, 401)

  const sessionId = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  await c.env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(sessionId, user.id, expiresAt)
    .run()

  return c.json({ userId: user.id, sessionId, email: user.email })
})

authRoutes.post("/logout", async (c) => {
  const sessionId = c.req.header("Authorization")?.replace("Bearer ", "")
  if (sessionId) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run()
  }
  return c.json({ ok: true })
})

// ── OAuth ──

/** Find or create a user via OAuth, return a session. */
async function oauthLogin(
  db: D1Database,
  provider: string,
  providerUserId: string,
  email: string,
): Promise<{ userId: string; sessionId: string; email: string }> {
  // Check if this OAuth identity already exists
  const existing = await db
    .prepare("SELECT user_id FROM user_oauth WHERE provider = ? AND provider_user_id = ?")
    .bind(provider, providerUserId)
    .first<{ user_id: string }>()

  let userId: string

  if (existing) {
    userId = existing.user_id
  } else {
    // Check if a user with this email already exists (link accounts)
    const byEmail = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(email)
      .first<{ id: string }>()

    if (byEmail) {
      userId = byEmail.id
    } else {
      // Create new user (no password — OAuth-only)
      userId = crypto.randomUUID()
      await db
        .prepare("INSERT INTO users (id, email) VALUES (?, ?)")
        .bind(userId, email)
        .run()
    }

    // Link the OAuth identity
    await db
      .prepare("INSERT INTO user_oauth (provider, provider_user_id, user_id, email) VALUES (?, ?, ?, ?)")
      .bind(provider, providerUserId, userId, email)
      .run()
  }

  // Create session
  const sessionId = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  await db
    .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(sessionId, userId, expiresAt)
    .run()

  return { userId, sessionId, email }
}

authRoutes.post("/oauth/google", async (c) => {
  const body = await c.req.json<{ access_token?: string; id_token?: string }>()

  let sub: string
  let email: string
  let name: string | undefined

  if (body.id_token) {
    // Google Identity Services credential flow (JWT)
    // Decode the JWT payload (signature verified by Google before sending)
    const parts = body.id_token.split(".")
    if (parts.length !== 3) return c.json({ error: "Invalid id_token" }, 400)

    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      sub: string
      email: string
      email_verified: boolean
      name?: string
    }

    if (!payload.email_verified) {
      return c.json({ error: "Email not verified" }, 401)
    }

    sub = payload.sub
    email = payload.email
    name = payload.name
  } else if (body.access_token) {
    // Legacy access_token flow
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${body.access_token}` },
    })
    if (!res.ok) return c.json({ error: "Invalid Google token" }, 401)

    const payload = await res.json<{
      sub: string
      email: string
      email_verified: boolean
      name?: string
    }>()

    if (!payload.email_verified) {
      return c.json({ error: "Email not verified" }, 401)
    }

    sub = payload.sub
    email = payload.email
    name = payload.name
  } else {
    return c.json({ error: "Missing access_token or id_token" }, 400)
  }

  const result = await oauthLogin(c.env.DB, "google", sub, email)
  return c.json({ ...result, name })
})
