import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState, useEffect } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { getApiBaseUrl, setSessionId } from "@/lib/services"

export const Route = createFileRoute("/_app/account")({
  component: AccountPage,
})

function getGoogleClientId(): string | undefined {
  return (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || undefined
}

function AccountPage() {
  const sessionId = localStorage.getItem("skwotty_session")
  const userJson = localStorage.getItem("skwotty_user")
  const user = userJson ? JSON.parse(userJson) : null

  if (sessionId && user) {
    return <ConnectedView user={user} />
  }

  return <AuthView />
}

// ── Connected view ──

function ConnectedView({ user }: { user: { id: string; email: string; name?: string } }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  async function handleLogout() {
    try {
      await fetch(`${getApiBaseUrl()}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("skwotty_session")}` },
      })
    } catch {}
    setSessionId(null)
    localStorage.removeItem("skwotty_user")
    queryClient.clear()
    navigate({ to: "/account" })
  }

  return (
    <div className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-2xl font-bold">Account</h1>

      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-lg font-bold">
            {(user.name || user.email || "U").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-medium">{user.name || "User"}</p>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full rounded-lg border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
        >
          Log Out
        </button>
      </div>
    </div>
  )
}

// ── Auth view ──

type AuthMode = "login" | "signup"

function AuthView() {
  const [mode, setMode] = useState<AuthMode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const apiUrl = getApiBaseUrl()
  const googleClientId = getGoogleClientId()

  async function handleAuthSuccess(sessionId: string, user: { id: string; email: string; name?: string | null }) {
    setSessionId(sessionId)
    localStorage.setItem("skwotty_user", JSON.stringify(user))
    queryClient.clear()
    navigate({ to: "/dashboard" })
  }

  // Handle Google OAuth redirect return
  useEffect(() => {
    const hash = window.location.hash
    if (!hash.includes("access_token")) return

    const params = new URLSearchParams(hash.substring(1))
    const accessToken = params.get("access_token")
    if (!accessToken) return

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
        await handleAuthSuccess(data.sessionId, data.user)
      } catch (err) {
        console.error("[Auth] Google error:", err)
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
      await handleAuthSuccess(data.sessionId, data.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  function handleGoogleLogin() {
    if (!googleClientId) return
    const redirectUri = window.location.origin + "/account"
    const params = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: redirectUri,
      response_type: "token",
      scope: "email profile",
      prompt: "select_account",
    })
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  }

  return (
    <div className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-2xl font-bold">{mode === "login" ? "Log In" : "Create Account"}</h1>
      <p className="text-muted-foreground text-sm">
        Sign in to access your workout data.
      </p>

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
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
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
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              placeholder="Min 6 characters"
            />
          </div>

          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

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
    </div>
  )
}
