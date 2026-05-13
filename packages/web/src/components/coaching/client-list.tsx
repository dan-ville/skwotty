import { useState, useMemo } from "react"
import { Search, Plus, UserPlus } from "lucide-react"
import { useCoachingClients, useCoachingInvites } from "@/lib/api"
import type { Invite } from "@/lib/api/types"
import { filterAndSearchClients, type RosterFilter } from "@/lib/coaching/filter-clients"
import { ClientCard } from "./client-card"
import { InviteCard } from "./invite-card"
import { InviteModal } from "./invite-modal"
import { cn } from "@/lib/utils"

const FILTERS: { key: RosterFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "pending", label: "Pending" },
  { key: "paused", label: "Paused" },
  { key: "archived", label: "Archived" },
]

export function ClientList() {
  const clients = useCoachingClients()
  const { sent } = useCoachingInvites()
  const [filter, setFilter] = useState<RosterFilter>("all")
  const [query, setQuery] = useState("")
  const [inviteOpen, setInviteOpen] = useState(false)

  const pendingInvites: Invite[] = useMemo(
    () => sent.filter((i) => i.claimedAt == null && new Date(i.expiresAt) > new Date()),
    [sent],
  )

  const filteredClients = useMemo(
    () => filterAndSearchClients(clients.data, filter, query),
    [clients.data, filter, query],
  )

  const counts = useMemo(() => {
    const byStatus = clients.data.reduce<Record<string, number>>((acc, r) => {
      acc[r.coachClient.status] = (acc[r.coachClient.status] ?? 0) + 1
      return acc
    }, {})
    return {
      all: clients.data.length,
      active: byStatus.active ?? 0,
      paused: byStatus.paused ?? 0,
      pending: pendingInvites.length,
      archived: byStatus.ended ?? 0,
    }
  }, [clients.data, pendingInvites])

  const activeCount = counts.active
  const showInvitesInGrid = filter === "all" || filter === "pending"

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Your Clients</h1>
          <p className="text-sm text-muted-foreground">
            {activeCount} active · {pendingInvites.length} pending
          </p>
        </div>
        <button
          onClick={() => setInviteOpen(true)}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">Invite client</span>
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or email"
            className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-900 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              filter === f.key
                ? "border-primary bg-primary/10 text-primary"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800",
            )}
          >
            {f.label} · {counts[f.key]}
          </button>
        ))}
      </div>

      {clients.isLoading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : filteredClients.length === 0 && pendingInvites.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-zinc-800 py-16 text-center">
          <UserPlus className="mb-4 h-12 w-12 text-muted-foreground/30" />
          <h3 className="text-lg font-semibold">No clients yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">Invite someone to get started.</p>
          <button
            onClick={() => setInviteOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Invite client
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {showInvitesInGrid && pendingInvites.map((inv) => <InviteCard key={inv.id} invite={inv} />)}
          {filteredClients.map((row) => <ClientCard key={row.coachClient.id} row={row} />)}
        </div>
      )}

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  )
}
