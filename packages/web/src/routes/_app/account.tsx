import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState, useCallback } from "react"
import { useSync } from "@/lib/sync/sync-context"
import { getSyncServerUrl, getGoogleClientId } from "@/lib/sync/config"
import { GoogleOAuthProvider, useGoogleLogin } from "@react-oauth/google"
import type { SyncAccount } from "@skwotty/core"

export const Route = createFileRoute("/_app/account")({
  component: AccountPage,
})

function AccountPage() {
  const { account, isEnabled, state, lastSyncTime, syncNow, disconnect, connect } = useSync()

  if (isEnabled && account) {
    return <ConnectedView account={account} state={state} lastSyncTime={lastSyncTime} syncNow={syncNow} disconnect={disconnect} />
  }

  const googleClientId = getGoogleClientId()

  // Wrap in GoogleOAuthProvider only if we have a client ID
  if (googleClientId) {
    return (
      <GoogleOAuthProvider clientId={googleClientId}>
        <AuthView connect={connect} showGoogle />
      </GoogleOAuthProvider>
    )
  }

  return <AuthView connect={connect} showGoogle={false} />
}

// ── Connected view ──

function ConnectedView({
  account,
  state,
  lastSyncTime,
  syncNow,
  disconnect,
}: {
  account: SyncAccount
  state: string
  lastSyncTime: string | null
  syncNow: () => Promise<void>
  disconnect: () => Promise<void>
}) {
  return (
    <div className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-2xl font-bold">Sync Account</h1>

      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center text-lg">
            {"\u2601\uFE0F"}
          </div>
          <div>
            <p className="font-medium">Sync enabled</p>
            <p className="text-sm text-muted-foreground">
              {account.email && <span className="block">{account.email}</span>}
              {state === "syncing" ? "Syncing..." : state === "error" ? "Sync error" : "Your data syncs across devices"}
            </p>
          </div>
        </div>

        {lastSyncTime && (
          <p className="text-sm text-muted-foreground">
            Last synced: {new Date(lastSyncTime).toLocaleTimeString()}
          </p>
        )}

        <button
          onClick={() => syncNow()}
          disabled={state === "syncing"}
          className="w-full rounded-lg border border-border px-4 py-2 text-sm hover:bg-secondary transition-colors disabled:opacity-50"
        >
          {state === "syncing" ? "Syncing..." : "Sync Now"}
        </button>

        <button
          onClick={() => disconnect()}
          className="w-full rounded-lg border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
        >
          Disconnect & Logout
        </button>
      </div>
    </div>
  )
}

// ── Auth view ──

type AuthMode = "login" | "signup"

function AuthView({ connect, showGoogle }: { connect: (account: SyncAccount) => Promise<void>; showGoogle: boolean }) {
  const [mode, setMode] = useState<AuthMode>("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const serverUrl = getSyncServerUrl()

  const handleConnect = useCallback(async (userId: string, sessionId: string, userEmail?: string, userName?: string) => {
    await connect({
      serverUrl,
      sessionId,
      userId,
      deviceId: crypto.randomUUID(),
      email: userEmail,
      name: userName,
    })
    navigate({ to: "/dashboard" })
  }, [connect, serverUrl, navigate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const endpoint = mode === "signup" ? "/auth/signup" : "/auth/login"
      const res = await fetch(`${serverUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error((data as any).error || `Request failed: ${res.status}`)
      }

      const { userId, sessionId, email: userEmail } = (await res.json()) as { userId: string; sessionId: string; email: string }
      await handleConnect(userId, sessionId, userEmail)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-2xl font-bold">{mode === "login" ? "Log In" : "Create Account"}</h1>
      <p className="text-muted-foreground text-sm">
        {mode === "login"
          ? "Sign in to sync your workout data across devices."
          : "Create an account to sync your workout data across devices. Your data stays on your device \u2014 sync is optional."}
      </p>

      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        {/* Google OAuth */}
        {showGoogle && (
          <GoogleSignInButton
            serverUrl={serverUrl}
            onConnect={handleConnect}
            onError={setError}
          />
        )}

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-card px-2 text-muted-foreground">or continue with email</span>
          </div>
        </div>

        {/* Email/password form */}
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
              minLength={8}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              placeholder="Min 8 characters"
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

        {/* Toggle login/signup */}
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

// ── Google Sign-In (using @react-oauth/google) ──

function GoogleSignInButton({
  serverUrl,
  onConnect,
  onError,
}: {
  serverUrl: string
  onConnect: (userId: string, sessionId: string, email?: string, name?: string) => Promise<void>
  onError: (error: string) => void
}) {
  const [loading, setLoading] = useState(false)

  const login = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      console.log("[Auth] Google token received")
      setLoading(true)
      try {
        const res = await fetch(`${serverUrl}/auth/oauth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access_token: tokenResponse.access_token }),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error((data as any).error || `Google auth failed: ${res.status}`)
        }

        const { userId, sessionId, email, name } = (await res.json()) as {
          userId: string; sessionId: string; email: string; name?: string
        }
        console.log("[Auth] Got session, connecting...", { userId, email, name })
        await onConnect(userId, sessionId, email, name)
        console.log("[Auth] Connected successfully!")
      } catch (err) {
        console.error("[Auth] Error:", err)
        onError(err instanceof Error ? err.message : "Google sign-in failed")
      } finally {
        setLoading(false)
      }
    },
    onError: (error) => {
      console.error("[Auth] Google login error:", error)
      onError("Google sign-in failed")
    },
    onNonOAuthError: (error) => {
      console.error("[Auth] Google non-OAuth error:", error)
      // Don't show error for popup_closed (user just cancelled)
      if (error.type !== "popup_closed") {
        onError(error.message || "Google sign-in error")
      }
    },
    scope: "email profile",
  })

  return (
    <button
      type="button"
      onClick={() => login()}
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
  )
}
