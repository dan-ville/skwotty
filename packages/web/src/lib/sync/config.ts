const env = (import.meta as any).env ?? {}

export function getSyncServerUrl(): string {
  return env.VITE_SYNC_SERVER_URL || "https://skwotty-sync.dvillegaspro.workers.dev"
}

export function getGoogleClientId(): string | undefined {
  return env.VITE_GOOGLE_CLIENT_ID || undefined
}
