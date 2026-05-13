import type { ClientRosterRow } from "@/lib/api/types"

export type RosterFilter = "all" | "active" | "paused" | "pending" | "archived"

export function filterAndSearchClients(
  rows: ClientRosterRow[],
  filter: RosterFilter,
  query: string,
): ClientRosterRow[] {
  const q = query.trim().toLowerCase()
  return rows.filter((row) => {
    if (filter !== "all") {
      const target = filter === "archived" ? "ended" : filter
      if (row.coachClient.status !== target) return false
    }
    if (q) {
      const name = (row.client.name ?? "").toLowerCase()
      const email = row.client.email.toLowerCase()
      if (!name.includes(q) && !email.includes(q)) return false
    }
    return true
  })
}
