import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState, useEffect } from "react"
import { useAuth } from "@/lib/auth-context"
import { getApiBaseUrl } from "@/lib/services"
import { Dumbbell } from "lucide-react"

export const Route = createFileRoute("/")({
  component: LandingPage,
})

function getGoogleClientId(): string | undefined {
  return (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || undefined
}

/** The production origin registered in Google OAuth Console. */
const PRODUCTION_ORIGIN =
  (import.meta as any).env?.VITE_PRODUCTION_ORIGIN || "https://skwotty.vercel.app"

function isPreviewDeployment(): boolean {
  const host = window.location.hostname
  // Vercel previews: <project>-<hash>-<scope>.vercel.app or <project>-git-<branch>-<scope>.vercel.app
  // Production: exact match with PRODUCTION_ORIGIN
  return (
    host.endsWith(".vercel.app") &&
    window.location.origin !== PRODUCTION_ORIGIN
  )
}

function LandingPage() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()

  // Synchronously detect proxy redirect on first render so we can
  // block the isAuthenticated redirect before any effects fire.
  const [isProxyRequest] = useState(() => {
    const hash = window.location.hash
    if (!hash.includes("access_token")) return false
    const params = new URLSearchParams(hash.substring(1))
    const stateRaw = params.get("state")
    if (!stateRaw) return false
    try {
      const state = JSON.parse(decodeURIComponent(stateRaw))
      return !!(state.previewOrigin && state.previewOrigin !== window.location.origin)
    } catch { return false }
  })

  // Process proxy redirect: exchange token and bounce back to preview
  useEffect(() => {
    if (!isProxyRequest) return

    const hash = window.location.hash
    const params = new URLSearchParams(hash.substring(1))
    const accessToken = params.get("access_token")!
    const state = JSON.parse(decodeURIComponent(params.get("state")!))
    const previewOrigin = state.previewOrigin as string

    window.history.replaceState(null, "", window.location.pathname)

    const apiUrl = getApiBaseUrl()
    ;(async () => {
      const res = await fetch(`${apiUrl}/v1/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: accessToken }),
      })
      if (!res.ok) {
        // Fallback: just reload without hash so normal flow takes over
        window.location.href = window.location.pathname
        return
      }
      const { data } = await res.json()

      const redirect = new URL("/", previewOrigin)
      redirect.searchParams.set("auth_session", data.sessionId)
      redirect.searchParams.set("auth_user", JSON.stringify(data.user))
      window.location.href = redirect.toString()
    })()
  }, [isProxyRequest])

  // If already authenticated (and NOT a proxy bounce), redirect to dashboard
  useEffect(() => {
    if (isAuthenticated && !isProxyRequest) {
      const pendingClaim = sessionStorage.getItem("pending_invite_claim")
      if (pendingClaim) {
        navigate({ to: "/coaching/invite/$token", params: { token: pendingClaim } })
      } else {
        navigate({ to: "/dashboard" })
      }
    }
  }, [isAuthenticated, isProxyRequest, navigate])

  if (isProxyRequest) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">Redirecting...</p>
      </div>
    )
  }

  if (isAuthenticated) return null

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm space-y-8">
        {/* Logo / Brand */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary">
            <Dumbbell className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold">Skwotty</h1>
          <p className="text-muted-foreground">
            Track your workouts. Crush your PRs.
          </p>
        </div>

        {/* Auth form */}
        <AuthForm onLogin={login} />
      </div>
    </div>
  )
}

type AuthMode = "login" | "signup"

function AuthForm({ onLogin }: { onLogin: (sessionId: string, user: { id: string; email: string; name?: string | null }) => void }) {
  const [mode, setMode] = useState<AuthMode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const apiUrl = getApiBaseUrl()
  const googleClientId = getGoogleClientId()

  // Handle auth data forwarded from production to preview via query params
  useEffect(() => {
    const search = new URLSearchParams(window.location.search)
    const sessionId = search.get("auth_session")
    const userJson = search.get("auth_user")
    if (!sessionId || !userJson) return

    window.history.replaceState(null, "", window.location.pathname)
    try {
      const user = JSON.parse(userJson)
      onLogin(sessionId, user)
    } catch {
      setError("Failed to restore session from redirect")
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Handle Google OAuth redirect return (non-proxy case — direct login on this origin)
  useEffect(() => {
    const hash = window.location.hash
    if (!hash.includes("access_token")) return

    const params = new URLSearchParams(hash.substring(1))
    const accessToken = params.get("access_token")
    if (!accessToken) return

    // If there's a state with previewOrigin, the top-level proxy handler deals with it
    const stateRaw = params.get("state")
    if (stateRaw) {
      try {
        const state = JSON.parse(decodeURIComponent(stateRaw))
        if (state.previewOrigin && state.previewOrigin !== window.location.origin) return
      } catch { /* not a JSON state, proceed normally */ }
    }

    window.history.replaceState(null, "", window.location.pathname + window.location.search)

    setLoading(true)
    ;(async () => {
      try {
        const res = await fetch(`${apiUrl}/v1/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: accessToken }),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error((data as any).error?.message || `Google auth failed: ${res.status}`)
        }

        const { data } = await res.json()
        onLogin(data.sessionId, data.user)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Google sign-in failed")
      } finally {
        setLoading(false)
      }
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const endpoint = mode === "signup" ? "/v1/auth/signup" : "/v1/auth/login"
      const res = await fetch(`${apiUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error((data as any).error?.message || `Request failed: ${res.status}`)
      }

      const { data } = await res.json()
      onLogin(data.sessionId, data.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  function handleGoogleLogin() {
    if (!googleClientId) return
    const preview = isPreviewDeployment()
    const redirectUri = preview ? PRODUCTION_ORIGIN : window.location.origin
    const params = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: redirectUri,
      response_type: "token",
      scope: "email profile",
      prompt: "select_account",
    })
    // Pass preview origin through OAuth state so production can redirect back
    if (preview) {
      params.set("state", encodeURIComponent(JSON.stringify({ previewOrigin: window.location.origin })))
    }
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  }

  return (
    <div className="rounded-xl border border-border bg-card p-6 space-y-4">
      {googleClientId && (
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-medium hover:bg-secondary transition-colors disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          {loading ? "Signing in..." : "Continue with Google"}
        </button>
      )}

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-card px-2 text-muted-foreground">or continue with email</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-sm font-medium mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="Min 6 characters"
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {loading ? "Please wait..." : mode === "login" ? "Log In" : "Create Account"}
        </button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <button onClick={() => { setMode("signup"); setError(null) }} className="text-primary hover:underline">
              Sign up
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button onClick={() => { setMode("login"); setError(null) }} className="text-primary hover:underline">
              Log in
            </button>
          </>
        )}
      </p>
    </div>
  )
}
