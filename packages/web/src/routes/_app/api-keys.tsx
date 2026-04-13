import { useState } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Key, Plus, Copy, Trash2, LogIn } from "lucide-react"
import { useApiKeys } from "@/lib/api"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/components/ui/toast"

export const Route = createFileRoute("/_app/api-keys")({
  component: ApiKeysPage,
})

function ApiKeysPage() {
  const { toast } = useToast()
  const { data: keys, isLoading, create, revoke } = useApiKeys()
  const [newKeyName, setNewKeyName] = useState("")
  const [showCreate, setShowCreate] = useState(false)
  const [createdKey, setCreatedKey] = useState<string | null>(null)

  const { isAuthenticated } = useAuth()

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">API Keys</h1>
        <p className="text-sm text-muted-foreground">
          Manage keys for programmatic access to your data
        </p>
      </div>

      {!isAuthenticated ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
            <Key className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Sign in to generate API keys</p>
            <p className="text-sm text-muted-foreground">
              API keys are tied to your account. Log in or create an account to
              get started.
            </p>
          </div>
          <Link
            to="/account"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90"
          >
            <LogIn className="h-4 w-4" />
            Go to Account
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Create key button */}
          <div className="flex justify-end">
            {!showCreate && !createdKey && (
              <button
                onClick={() => setShowCreate(true)}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Generate Key
              </button>
            )}
          </div>

          {/* Create key form */}
          {showCreate && !createdKey && (
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Key name (e.g. 'my script', 'zapier')"
                className="h-11 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (!newKeyName.trim()) return
                    create.mutate(
                      { name: newKeyName.trim() },
                      {
                        onSuccess: (data) => {
                          setCreatedKey(data.key)
                          setShowCreate(false)
                          setNewKeyName("")
                        },
                        onError: () => toast("Failed to create key", "error"),
                      },
                    )
                  }}
                  disabled={!newKeyName.trim() || create.isPending}
                  className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                >
                  Generate
                </button>
                <button
                  onClick={() => {
                    setShowCreate(false)
                    setNewKeyName("")
                  }}
                  className="flex h-10 items-center rounded-lg px-4 text-sm text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Newly created key */}
          {createdKey && (
            <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="text-sm font-medium text-amber-500">
                Copy this key now — it won't be shown again.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-secondary px-3 py-2 font-mono text-sm break-all">
                  {createdKey}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(createdKey)
                    toast("Copied to clipboard", "success")
                  }}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-secondary"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
              <button
                onClick={() => setCreatedKey(null)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Done
              </button>
            </div>
          )}

          {/* Keys list */}
          {isLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !keys?.length ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center">
              <p className="text-sm text-muted-foreground">
                No API keys yet. Generate one to get started.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {keys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{k.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">
                      {k.keyPrefix} · Created{" "}
                      {new Date(k.createdAt).toLocaleDateString()}
                      {k.lastUsedAt &&
                        ` · Last used ${new Date(k.lastUsedAt).toLocaleDateString()}`}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (
                        confirm("Revoke this API key? This cannot be undone.")
                      )
                        revoke.mutate(k.id, {
                          onSuccess: () => toast("Key revoked", "success"),
                          onError: () => toast("Failed to revoke", "error"),
                        })
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
