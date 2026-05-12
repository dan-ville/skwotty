export type Bindings = {
  DATABASE_URL: string
  MEDIA_BUCKET: R2Bucket
  SENTRY_DSN: string
  SENTRY_ENVIRONMENT?: string
  APP_PUBLIC_URL?: string
}

export type Variables = {
  userId: string
}

export type AppEnv = { Bindings: Bindings; Variables: Variables }
