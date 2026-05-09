export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
  SENTRY_DSN: string
  SENTRY_ENVIRONMENT?: string
}

export type Variables = {
  userId: string
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
