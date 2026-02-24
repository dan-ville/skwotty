import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

export const Route = createFileRoute("/_app/account")({
  component: AccountPage,
})

type AuthMode = "login" | "signup"

function AccountPage() {
  const [syncAccount, setSyncAccount] = useState<{
    serverUrl: string
    sessionId: string
    userId: string
  } | null>(() => {
    const stored = localStorage.getItem("sync_account")
    return stored ? JSON.parse(stored) : null
  })

  const [mode, setMode] = useState<AuthMode>("login")
  const [serverUrl, setServerUrl] = useState("https://skwotty-sync.workers.dev")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
        throw new Error(data.error || `Request failed: ${res.status}`)
      }

      const { userId, sessionId } = (await res.json()) as { userId: string; sessionId: string }

      const account = { serverUrl, sessionId, userId }
      localStorage.setItem("sync_account", JSON.stringify(account))
      setSyncAccount(account)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    const stored = localStorage.getItem("sync_account")
    if (stored) {
      const { serverUrl: url, sessionId } = JSON.parse(stored)
      fetch(`${url}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionId}` },
      }).catch(() => {})
    }
    localStorage.removeItem("sync_account")
    setSyncAccount(null)
  }

  if (syncAccount) {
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
                Your data syncs across devices
              </p>
            </div>
          </div>

          <div className="text-sm text-muted-foreground space-y-1">
            <p>Server: {syncAccount.serverUrl}</p>
            <p>User ID: {syncAccount.userId.slice(0, 8)}...</p>
          </div>

          <button
            onClick={handleLogout}
            className="w-full rounded-lg border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
          >
            Disconnect & Logout
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-2xl font-bold">Sync Account</h1>
      <p className="text-muted-foreground text-sm">
        Create an account to sync your workout data across devices.
        Your data stays on your device — sync is optional.
      </p>

      <div className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex gap-2">
          <button
            onClick={() => setMode("login")}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              mode === "login" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
            }`}
          >
            Log In
          </button>
          <button
            onClick={() => setMode("signup")}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              mode === "signup" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium mb-1">Server URL</label>
            <input
              type="url"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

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
            {loading ? "Please wait..." : mode === "signup" ? "Create Account" : "Log In"}
          </button>
        </form>
      </div>
    </div>
  )
}
