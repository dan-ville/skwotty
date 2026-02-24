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

  return c.json({ userId: id, sessionId })
})

authRoutes.post("/login", async (c) => {
  const { email, password } = await c.req.json<{ email: string; password: string }>()
  const user = await c.env.DB.prepare("SELECT id, hashed_password FROM users WHERE email = ?")
    .bind(email)
    .first<{ id: string; hashed_password: string }>()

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

  return c.json({ userId: user.id, sessionId })
})

authRoutes.post("/logout", async (c) => {
  const sessionId = c.req.header("Authorization")?.replace("Bearer ", "")
  if (sessionId) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run()
  }
  return c.json({ ok: true })
})
