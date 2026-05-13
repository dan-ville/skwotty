import { describe, it, expect } from "vitest"
import { filterAndSearchClients, type RosterFilter } from "../filter-clients"
import type { ClientRosterRow } from "@/lib/api/types"

function row(status: "active" | "paused" | "ended" | "pending", name: string, email: string): ClientRosterRow {
  return {
    coachClient: {
      id: `cc-${name}`, coachId: "c", clientId: `u-${name}`,
      status, acceptedAt: null, pausedAt: null, endedAt: null, notes: "", createdAt: "",
    },
    client: { id: `u-${name}`, name, email },
    lastLoggedAt: null,
    kpis: {
      weeklyCompletion: { completed: 0, planned: 0, ratio: 0 },
      adherence: { current: 0, prior: 0, delta: 0 },
      prs: { count: 0, exercises: [] },
      avgRpe: { current: null, prior: null, delta: 0 },
    },
  }
}

const ROWS: ClientRosterRow[] = [
  row("active", "Alice", "alice@x.com"),
  row("paused", "Bob", "bob@x.com"),
  row("active", "Carla", "carla@x.com"),
  row("pending", "Dave", "dave@x.com"),
]

describe("filterAndSearchClients", () => {
  it("returns all rows when filter='all' and query empty", () => {
    expect(filterAndSearchClients(ROWS, "all", "").map(r => r.client.name)).toEqual(["Alice", "Bob", "Carla", "Dave"])
  })

  it("filters by status", () => {
    expect(filterAndSearchClients(ROWS, "active" as RosterFilter, "").map(r => r.client.name)).toEqual(["Alice", "Carla"])
    expect(filterAndSearchClients(ROWS, "paused" as RosterFilter, "").map(r => r.client.name)).toEqual(["Bob"])
  })

  it("searches by name (case insensitive)", () => {
    expect(filterAndSearchClients(ROWS, "all", "ali").map(r => r.client.name)).toEqual(["Alice"])
    expect(filterAndSearchClients(ROWS, "all", "ALI").map(r => r.client.name)).toEqual(["Alice"])
  })

  it("searches by email", () => {
    expect(filterAndSearchClients(ROWS, "all", "bob@").map(r => r.client.name)).toEqual(["Bob"])
  })

  it("combines filter + query", () => {
    expect(filterAndSearchClients(ROWS, "active" as RosterFilter, "carla").map(r => r.client.name)).toEqual(["Carla"])
    expect(filterAndSearchClients(ROWS, "paused" as RosterFilter, "alice").map(r => r.client.name)).toEqual([])
  })
})
