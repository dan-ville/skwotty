export type RateLimiter = {
  limit: (opts: { key: string }) => Promise<{ success: boolean }>
}

export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
  SENTRY_DSN: string
  SENTRY_ENVIRONMENT?: string
  APP_PUBLIC_URL?: string
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
  GITHUB_FEEDBACK_TOKEN?: string
  GITHUB_FEEDBACK_REPO?: string
  // Cloudflare Rate Limiting bindings. May be undefined in local dev — middleware
  // falls back to an in-memory limiter when missing.
  RATE_LIMITER?: RateLimiter
  AUTH_RATE_LIMITER?: RateLimiter
}

export type Variables = {
  userId: string
  // null when authenticated via a session token (web/mobile login).
  apiKeyId: string | null
  // null = full access (session token or legacy key with no scope list).
  // Array = explicit scope list; route handlers check membership.
  scopes: string[] | null
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
