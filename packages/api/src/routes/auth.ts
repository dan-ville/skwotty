import { Hono } from "hono"
import { eq } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import { users, sessions, userOauth } from "../db/schema"
import { hashPassword, verifyPassword } from "../lib/password"
import { verifyGoogleToken } from "../lib/google-oauth"
import { success, error, noContent } from "../lib/response"

export const authRoutes = new Hono<AppEnv>()

function createSessionId(): string {
  return crypto.randomUUID()
}

function sessionExpiresAt(): Date {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
}

// POST /v1/auth/signup
authRoutes.post("/signup", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { email, password, name } = await c.req.json<{
    email: string
    password: string
    name?: string
  }>()

  if (!email || !password) {
    return error(c, "validation_error", "Email and password are required", 400)
  }

  if (password.length < 6) {
    return error(c, "validation_error", "Password must be at least 6 characters", 400)
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) {
    return error(c, "conflict", "Email already registered", 400)
  }

  const userId = crypto.randomUUID()
  const hashed = await hashPassword(password)
  const sessionId = createSessionId()

  await db.insert(users).values({
    id: userId,
    email,
    name: name ?? null,
    hashedPassword: hashed,
  })

  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt: sessionExpiresAt(),
  })

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)

  return success(c, { sessionId, user: { id: user.id, email: user.email, name: user.name } }, 201)
})

// POST /v1/auth/login
authRoutes.post("/login", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { email, password } = await c.req.json<{ email: string; password: string }>()

  if (!email || !password) {
    return error(c, "validation_error", "Email and password are required", 400)
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user || !user.hashedPassword) {
    return error(c, "unauthorized", "Invalid email or password", 401)
  }

  const valid = await verifyPassword(password, user.hashedPassword)
  if (!valid) {
    return error(c, "unauthorized", "Invalid email or password", 401)
  }

  const sessionId = createSessionId()
  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    expiresAt: sessionExpiresAt(),
  })

  return success(c, { sessionId, user: { id: user.id, email: user.email, name: user.name } })
})

// POST /v1/auth/google
authRoutes.post("/google", async (c) => {
  const db = createDb(c.env.DATABASE_URL)
  const { token } = await c.req.json<{ token: string }>()

  if (!token) {
    return error(c, "validation_error", "Token is required", 400)
  }

  const googleUser = await verifyGoogleToken(token)

  const [oauthRow] = await db
    .select({ userId: userOauth.userId })
    .from(userOauth)
    .where(eq(userOauth.providerUserId, googleUser.id))
    .limit(1)

  let userId: string

  if (oauthRow) {
    userId = oauthRow.userId
  } else {
    const [existingUser] = await db.select({ id: users.id }).from(users).where(eq(users.email, googleUser.email)).limit(1)

    if (existingUser) {
      userId = existingUser.id
    } else {
      userId = crypto.randomUUID()
      await db.insert(users).values({
        id: userId,
        email: googleUser.email,
        name: googleUser.name,
      })
    }

    await db.insert(userOauth).values({
      provider: "google",
      providerUserId: googleUser.id,
      userId,
      email: googleUser.email,
    })
  }

  const sessionId = createSessionId()
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    expiresAt: sessionExpiresAt(),
  })

  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)

  return success(c, { sessionId, user: { id: user!.id, email: user!.email, name: user!.name } })
})

// POST /v1/auth/logout
authRoutes.post("/logout", async (c) => {
  const header = c.req.header("Authorization")
  if (!header?.startsWith("Bearer ")) return noContent(c)

  const token = header.slice(7)
  const db = createDb(c.env.DATABASE_URL)
  await db.delete(sessions).where(eq(sessions.id, token))
  return noContent(c)
})
