# Coaching — Coach Roster + Invite Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Plan 2 from the coaching spec: coach can see their client roster (with KPI strip per client), invite new clients via email or copy-link, view pending invites, and a public invite landing page that lets the invitee accept/decline.

**Architecture:** Wires the existing `/v1/coaching/*` API (built in Plan 1) into the web app's services/hooks layer, then adds TanStack Router routes and React components under `packages/web/src/routes/_app/coaching/` and `packages/web/src/components/coaching/`. Pure helpers (relative time, status-dot color, list filtering) are unit-tested with Vitest; components verified visually + via `pnpm typecheck`.

**Tech Stack:** Vite + React 19, TanStack Router (file-based), TanStack Query, Tailwind, lucide-react, shadcn/ui primitives (Dialog, Button, Input, etc.). API is a Cloudflare Worker reachable at `VITE_API_URL` (default `https://skwotty-api.dvillegaspro.workers.dev`).

**Branch:** Continue on `feat/coaching-foundation` (per status doc — Plan 1's 18 commits live here, unmerged).

**Repo conventions confirmed from inspection:**
- Services layer (`packages/web/src/lib/services.ts`) wraps fetch calls; the file already has stub `coaching` methods that need to be replaced with real ones.
- Hooks live in `packages/web/src/lib/api/hooks/`, query keys centralized in `keys.ts`, and the `api` proxy auto-initializes services on first access.
- Existing `useCoaching` hook (`use-coaching.ts`) is built against an older shape — we replace it with two new hooks (`useCoachingClients`, `useCoachingInvites`) and update all consumers.
- Routes use TanStack Router file-based routing under `packages/web/src/routes/`. Public routes go at the top level (sibling of `_app.tsx`); auth-gated under `_app/`.
- No React component tests in the repo — `vitest.config.ts` only runs pure-logic tests under `lib/`. Component verification is `pnpm typecheck` + manual smoke in `pnpm dev`.
- Modal pattern: native `<dialog>`-based `Dialog` from `components/ui/dialog.tsx` (not Radix).

---

## File Structure

**New files:**
- `packages/web/src/lib/api/hooks/use-coaching-clients.ts` — roster query, KPI strip, lifecycle mutations (pause/resume/end)
- `packages/web/src/lib/api/hooks/use-coaching-invites.ts` — list/create/cancel/resend invite mutations
- `packages/web/src/lib/api/hooks/use-coaching-roles.ts` — combined "isCoach + isClient" check for sidebar visibility
- `packages/web/src/lib/coaching/relative-time.ts` — `formatRelativeTime(d)` + unit tests
- `packages/web/src/lib/coaching/__tests__/relative-time.test.ts`
- `packages/web/src/lib/coaching/status-dot.ts` — `lastLoggedDotColor(date)` + unit tests
- `packages/web/src/lib/coaching/__tests__/status-dot.test.ts`
- `packages/web/src/lib/coaching/filter-clients.ts` — `filterAndSearchClients(rows, filter, query)` + unit tests
- `packages/web/src/lib/coaching/__tests__/filter-clients.test.ts`
- `packages/web/src/components/coaching/shared/status-pill.tsx`
- `packages/web/src/components/coaching/shared/relative-time.tsx`
- `packages/web/src/components/coaching/client-card.tsx`
- `packages/web/src/components/coaching/invite-card.tsx`
- `packages/web/src/components/coaching/invite-modal.tsx`
- `packages/web/src/components/coaching/client-list.tsx`
- `packages/web/src/routes/_app/coaching/clients.tsx`
- `packages/web/src/routes/coaching.invite.$token.tsx` — public route, sibling of `_app.tsx` (no auth gate)

**Modified files:**
- `packages/web/src/lib/api/types.ts` — replace `CoachClient`, `SentInvite`, `ReceivedInvite`, `InvitesData` with shapes matching Plan 1 API; add `ClientRosterRow`, `Invite`, `CoachInvitesData`, `CoachKpis`
- `packages/web/src/lib/services.ts` — replace the stub `coaching` block (lines 384–390) with real methods hitting `/v1/coaching/*` and `/v1/coaching-public/*`
- `packages/web/src/lib/api/keys.ts` — add `queryKeys.coaching.clientDetail(id)`, `queryKeys.coaching.publicInvite(token)`, `queryKeys.coaching.roles`
- `packages/web/src/lib/api/hooks/index.ts` — drop `useCoaching` export, add new hook exports
- `packages/web/src/lib/api/index.ts` — same
- `packages/web/src/components/layout/nav.tsx` — replace stub `useUserRoles` with real `useCoachingRoles` from new hook
- `packages/web/src/routes/_app/coaching/index.tsx` — replace placeholder with role-based redirect
- `CHANGELOG.md` — append v0.x.y entry for Plan 2

**Deleted files:**
- `packages/web/src/lib/api/hooks/use-coaching.ts` — replaced by the two new hooks. No live callers (only `nav.tsx` referenced it via `useUserRoles` stub, which we replace).

---

## Task 1: Update API types to match Plan 1 response shapes

**Files:**
- Modify: `packages/web/src/lib/api/types.ts:147-174` (replace the `Coaching domain` block)

- [ ] **Step 1: Replace the coaching types block**

Open `packages/web/src/lib/api/types.ts` and find the `// ── Coaching domain ──` section (line 147). Replace everything from that header through the end of `InvitesData` with:

```typescript
// ── Coaching domain ──

export type CoachClientRow = {
  id: string;
  coachId: string;
  clientId: string;
  status: "pending" | "active" | "paused" | "ended";
  acceptedAt: string | null;
  pausedAt: string | null;
  endedAt: string | null;
  createdAt: string;
};

export type CoachKpis = {
  weeklyCompletion: { completed: number; planned: number; ratio: number };
  adherence: { current: number; prior: number; delta: number };
  prs: { count: number; exercises: string[] };
  avgRpe: { current: number | null; prior: number | null; delta: number };
};

export type ClientRosterRow = {
  coachClient: CoachClientRow;
  client: { id: string; name: string | null; email: string };
  lastLoggedAt: string | null;
  kpis: CoachKpis;
};

export type ClientDetail = {
  coachClient: CoachClientRow;
  client: { id: string; name: string | null; email: string };
  program: {
    id: string;
    coachId: string;
    clientId: string;
    name: string;
    description: string;
    status: string;
    startDate: string | null;
    weeks: number;
    createdAt: string;
  } | null;
  kpis: CoachKpis;
};

export type Invite = {
  id: string;
  coachId: string;
  email: string;
  token: string;
  message: string;
  expiresAt: string;
  claimedAt: string | null;
  claimedByUserId: string | null;
  createdAt: string;
};

export type InviteList = { sent: Invite[]; received: Invite[] };

export type PublicInviteLookup = {
  invite: { token: string; email: string; message: string; expiresAt: string };
  coach: { id: string; email: string; name: string | null };
};

export type ClaimInviteResult = {
  coachClient: CoachClientRow;
  program: ClientDetail["program"];
};
```

- [ ] **Step 2: Verify typecheck**

Run: `cd packages/web && pnpm exec tsc --noEmit`
Expected: errors limited to `use-coaching.ts` (which we delete in Task 10) and `nav.tsx` (which we update in Task 20) — those import the now-removed legacy types (`CoachClient`, `InvitesData`, etc.). No type errors elsewhere. These are expected and resolve in the later tasks.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/api/types.ts
git commit -m "feat(web): align coaching types with Plan 1 API shapes"
```

---

## Task 2: Wire services.ts to real /v1/coaching/* endpoints

**Files:**
- Modify: `packages/web/src/lib/services.ts:384-399` (replace the stub `coaching` and `programs` blocks for coaching-relevant methods)

- [ ] **Step 1: Replace the stub coaching block**

In `packages/web/src/lib/services.ts`, find the `const coaching = {` block (around line 384) and replace it with:

```typescript
  const coaching = {
    async listClients(): Promise<import("./api/types").ClientRosterRow[]> {
      const result = await apiFetch<{ clients: import("./api/types").ClientRosterRow[] }>("/v1/coaching/clients")
      return result.clients
    },
    async getClientDetail(clientId: string): Promise<import("./api/types").ClientDetail> {
      return apiFetch<import("./api/types").ClientDetail>(`/v1/coaching/clients/${clientId}`)
    },
    async pauseClient(clientId: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/pause`, { method: "PUT" })
    },
    async resumeClient(clientId: string): Promise<{ coachClient: import("./api/types").CoachClientRow }> {
      return apiFetch(`/v1/coaching/clients/${clientId}/resume`, { method: "PUT" })
    },
    async endClient(clientId: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/clients/${clientId}`, { method: "DELETE" })
    },
    async listInvites(): Promise<import("./api/types").InviteList> {
      return apiFetch<import("./api/types").InviteList>("/v1/coaching/invites")
    },
    async createInvite(input: { email: string; message?: string }): Promise<{ invite: import("./api/types").Invite; link: string }> {
      return apiFetch("/v1/coaching/invites", {
        method: "POST",
        body: JSON.stringify({ email: input.email, message: input.message ?? "" }),
      })
    },
    async cancelInvite(id: string): Promise<void> {
      await apiFetch<void>(`/v1/coaching/invites/${id}`, { method: "DELETE" })
    },
    async resendInvite(id: string): Promise<{ invite: import("./api/types").Invite; link: string }> {
      return apiFetch(`/v1/coaching/invites/${id}/resend`, { method: "POST" })
    },
    async lookupPublicInvite(token: string): Promise<import("./api/types").PublicInviteLookup> {
      // Public endpoint — no auth header needed. Bypass apiFetch's auth requirement.
      const res = await fetch(`${API_BASE_URL}/v1/coaching-public/invites/${token}`)
      const json = await res.json()
      if (!res.ok) {
        const err = new Error(json?.error?.message || `API error ${res.status}`)
        ;(err as any).status = res.status
        ;(err as any).code = json?.error?.code
        throw err
      }
      return json.data as import("./api/types").PublicInviteLookup
    },
    async claimInvite(token: string): Promise<import("./api/types").ClaimInviteResult> {
      return apiFetch<import("./api/types").ClaimInviteResult>(`/v1/coaching/invites/${token}/claim`, { method: "POST" })
    },
    async getMyCoach(): Promise<{
      coach: { id: string; email: string; name: string | null };
      coachClient: import("./api/types").CoachClientRow;
      program: import("./api/types").ClientDetail["program"];
      today: unknown;
      thisWeek: unknown[];
      recentActivity: unknown[];
    } | null> {
      try {
        return await apiFetch("/v1/coaching/my-coach")
      } catch (e: any) {
        if (e?.status === 404) return null
        throw e
      }
    },
  }
```

- [ ] **Step 2: Verify the file typechecks**

Run: `cd packages/web && pnpm exec tsc --noEmit`
Expected: typecheck succeeds for `services.ts`. Errors remain in `use-coaching.ts` and `nav.tsx` only.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/lib/services.ts
git commit -m "feat(web): wire coaching services to /v1/coaching API"
```

---

## Task 3: Pure helper — relative-time formatter (TDD)

**Files:**
- Create: `packages/web/src/lib/coaching/relative-time.ts`
- Create: `packages/web/src/lib/coaching/__tests__/relative-time.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/web/src/lib/coaching/__tests__/relative-time.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { formatRelativeTime } from "../relative-time"

const NOW = new Date("2026-05-13T12:00:00.000Z")

describe("formatRelativeTime", () => {
  it("returns 'just now' for less than 1 minute", () => {
    expect(formatRelativeTime(new Date("2026-05-13T11:59:30Z"), NOW)).toBe("just now")
  })

  it("returns minutes for under 1 hour", () => {
    expect(formatRelativeTime(new Date("2026-05-13T11:45:00Z"), NOW)).toBe("15m ago")
  })

  it("returns hours for under 1 day", () => {
    expect(formatRelativeTime(new Date("2026-05-13T09:00:00Z"), NOW)).toBe("3h ago")
  })

  it("returns days for under 7 days", () => {
    expect(formatRelativeTime(new Date("2026-05-11T12:00:00Z"), NOW)).toBe("2d ago")
  })

  it("returns weeks for 7–30 days", () => {
    expect(formatRelativeTime(new Date("2026-05-01T12:00:00Z"), NOW)).toBe("1w ago")
  })

  it("returns months for 30+ days", () => {
    expect(formatRelativeTime(new Date("2026-02-01T12:00:00Z"), NOW)).toBe("3mo ago")
  })

  it("returns 'never' for null input", () => {
    expect(formatRelativeTime(null, NOW)).toBe("never")
  })

  it("accepts ISO strings", () => {
    expect(formatRelativeTime("2026-05-13T09:00:00Z", NOW)).toBe("3h ago")
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/web && pnpm test -- relative-time`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement formatRelativeTime**

Create `packages/web/src/lib/coaching/relative-time.ts`:

```typescript
export function formatRelativeTime(input: Date | string | null, now: Date = new Date()): string {
  if (input == null) return "never"
  const then = typeof input === "string" ? new Date(input) : input
  const diffMs = now.getTime() - then.getTime()
  const sec = Math.floor(diffMs / 1000)
  if (sec < 60) return "just now"
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d ago`
  const week = Math.floor(day / 7)
  if (day < 30) return `${week}w ago`
  const month = Math.floor(day / 30)
  return `${month}mo ago`
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/web && pnpm test -- relative-time`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/relative-time.ts packages/web/src/lib/coaching/__tests__/relative-time.test.ts
git commit -m "feat(web): add formatRelativeTime helper for coaching UI"
```

---

## Task 4: Pure helper — status-dot color (TDD)

**Files:**
- Create: `packages/web/src/lib/coaching/status-dot.ts`
- Create: `packages/web/src/lib/coaching/__tests__/status-dot.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/web/src/lib/coaching/__tests__/status-dot.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { lastLoggedDotColor } from "../status-dot"

const NOW = new Date("2026-05-13T12:00:00.000Z")

describe("lastLoggedDotColor", () => {
  it("returns gray for null (never logged)", () => {
    expect(lastLoggedDotColor(null, NOW)).toBe("gray")
  })

  it("returns green if logged in last 7 days", () => {
    expect(lastLoggedDotColor(new Date("2026-05-10T12:00:00Z"), NOW)).toBe("green")
  })

  it("returns amber if logged 7–14 days ago", () => {
    expect(lastLoggedDotColor(new Date("2026-05-04T12:00:00Z"), NOW)).toBe("amber")
  })

  it("returns red if logged >14 days ago", () => {
    expect(lastLoggedDotColor(new Date("2026-04-20T12:00:00Z"), NOW)).toBe("red")
  })

  it("accepts ISO strings", () => {
    expect(lastLoggedDotColor("2026-05-10T12:00:00Z", NOW)).toBe("green")
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/web && pnpm test -- status-dot`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement lastLoggedDotColor**

Create `packages/web/src/lib/coaching/status-dot.ts`:

```typescript
export type DotColor = "gray" | "green" | "amber" | "red"

export function lastLoggedDotColor(input: Date | string | null, now: Date = new Date()): DotColor {
  if (input == null) return "gray"
  const then = typeof input === "string" ? new Date(input) : input
  const days = (now.getTime() - then.getTime()) / (24 * 60 * 60 * 1000)
  if (days <= 7) return "green"
  if (days <= 14) return "amber"
  return "red"
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/web && pnpm test -- status-dot`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/status-dot.ts packages/web/src/lib/coaching/__tests__/status-dot.test.ts
git commit -m "feat(web): add last-logged dot-color helper"
```

---

## Task 5: Pure helper — filter + search clients (TDD)

**Files:**
- Create: `packages/web/src/lib/coaching/filter-clients.ts`
- Create: `packages/web/src/lib/coaching/__tests__/filter-clients.test.ts`

- [ ] **Step 1: Write the failing test**

Create `packages/web/src/lib/coaching/__tests__/filter-clients.test.ts`:

```typescript
import { describe, it, expect } from "vitest"
import { filterAndSearchClients, type RosterFilter } from "../filter-clients"
import type { ClientRosterRow } from "@/lib/api/types"

function row(status: "active" | "paused" | "ended" | "pending", name: string, email: string): ClientRosterRow {
  return {
    coachClient: {
      id: `cc-${name}`, coachId: "c", clientId: `u-${name}`,
      status, acceptedAt: null, pausedAt: null, endedAt: null, createdAt: "",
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/web && pnpm test -- filter-clients`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement filterAndSearchClients**

Create `packages/web/src/lib/coaching/filter-clients.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/web && pnpm test -- filter-clients`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/coaching/filter-clients.ts packages/web/src/lib/coaching/__tests__/filter-clients.test.ts
git commit -m "feat(web): add roster filter+search helper"
```

---

## Task 6: Extend queryKeys for coaching

**Files:**
- Modify: `packages/web/src/lib/api/keys.ts:30-33` (the `coaching` block)

- [ ] **Step 1: Replace the coaching block in keys.ts**

In `packages/web/src/lib/api/keys.ts`, replace:

```typescript
  coaching: {
    clients: ["coaching", "clients"] as const,
    invites: ["coaching", "invites"] as const,
  },
```

with:

```typescript
  coaching: {
    clients: ["coaching", "clients"] as const,
    clientDetail: (id: string) => ["coaching", "clients", id] as const,
    invites: ["coaching", "invites"] as const,
    publicInvite: (token: string) => ["coaching", "public-invite", token] as const,
    myCoach: ["coaching", "my-coach"] as const,
    roles: ["coaching", "roles"] as const,
  },
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/lib/api/keys.ts
git commit -m "feat(web): extend query keys for coaching detail/invites/roles"
```

---

## Task 7: New hook — useCoachingClients

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-coaching-clients.ts`

- [ ] **Step 1: Write the hook**

Create `packages/web/src/lib/api/hooks/use-coaching-clients.ts`:

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ClientRosterRow, ClientDetail } from "../types"

export function useCoachingClients() {
  const queryClient = useQueryClient()

  const query = useQuery<ClientRosterRow[]>({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => api.coaching.listClients(),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["coaching"] })
  }

  const pause = useMutation({
    mutationFn: (clientId: string) => api.coaching.pauseClient(clientId),
    onSuccess: invalidate,
  })

  const resume = useMutation({
    mutationFn: (clientId: string) => api.coaching.resumeClient(clientId),
    onSuccess: invalidate,
  })

  const end = useMutation({
    mutationFn: (clientId: string) => api.coaching.endClient(clientId),
    onSuccess: invalidate,
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    pause,
    resume,
    end,
  }
}

export function useCoachingClient(clientId: string | undefined) {
  return useQuery<ClientDetail>({
    queryKey: clientId ? queryKeys.coaching.clientDetail(clientId) : ["coaching", "clients", "none"],
    queryFn: () => api.coaching.getClientDetail(clientId!),
    enabled: !!clientId,
  })
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-coaching-clients.ts
git commit -m "feat(web): add useCoachingClients hook"
```

---

## Task 8: New hook — useCoachingInvites

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-coaching-invites.ts`

- [ ] **Step 1: Write the hook**

Create `packages/web/src/lib/api/hooks/use-coaching-invites.ts`:

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { InviteList, Invite, PublicInviteLookup, ClaimInviteResult } from "../types"

export function useCoachingInvites() {
  const queryClient = useQueryClient()

  const query = useQuery<InviteList>({
    queryKey: queryKeys.coaching.invites,
    queryFn: () => api.coaching.listInvites(),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["coaching"] })
  }

  const create = useMutation({
    mutationFn: (input: { email: string; message?: string }) => api.coaching.createInvite(input),
    onSuccess: invalidate,
  })

  const cancel = useMutation({
    mutationFn: (id: string) => api.coaching.cancelInvite(id),
    onSuccess: invalidate,
  })

  const resend = useMutation({
    mutationFn: (id: string) => api.coaching.resendInvite(id),
    onSuccess: invalidate,
  })

  return {
    sent: (query.data?.sent ?? []) as Invite[],
    received: (query.data?.received ?? []) as Invite[],
    isLoading: query.isLoading,
    create,
    cancel,
    resend,
  }
}

export function usePublicInvite(token: string | undefined) {
  return useQuery<PublicInviteLookup>({
    queryKey: token ? queryKeys.coaching.publicInvite(token) : ["coaching", "public-invite", "none"],
    queryFn: () => api.coaching.lookupPublicInvite(token!),
    enabled: !!token,
    retry: false,
  })
}

export function useClaimInvite() {
  const queryClient = useQueryClient()
  return useMutation<ClaimInviteResult, Error, string>({
    mutationFn: (token: string) => api.coaching.claimInvite(token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] })
      queryClient.invalidateQueries({ queryKey: queryKeys.user.settings })
    },
  })
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-coaching-invites.ts
git commit -m "feat(web): add useCoachingInvites + usePublicInvite + useClaimInvite"
```

---

## Task 9: New hook — useCoachingRoles (sidebar visibility)

**Files:**
- Create: `packages/web/src/lib/api/hooks/use-coaching-roles.ts`

- [ ] **Step 1: Write the hook**

Create `packages/web/src/lib/api/hooks/use-coaching-roles.ts`:

```typescript
import { useQuery } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"

export type CoachingRoles = {
  isCoach: boolean
  isClient: boolean
  loading: boolean
}

export function useCoachingRoles(): CoachingRoles {
  const settings = useQuery({
    queryKey: queryKeys.user.settings,
    queryFn: () => api.user.getSettings(),
    staleTime: 30_000,
  })

  // my-coach 404s gracefully (returns null) when the user is not a client of anyone.
  const myCoach = useQuery({
    queryKey: queryKeys.coaching.myCoach,
    queryFn: () => api.coaching.getMyCoach(),
    staleTime: 30_000,
  })

  return {
    isCoach: !!settings.data?.isCoach,
    isClient: !!myCoach.data,
    loading: settings.isLoading || myCoach.isLoading,
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/lib/api/hooks/use-coaching-roles.ts
git commit -m "feat(web): add useCoachingRoles hook for sidebar visibility"
```

---

## Task 10: Wire up hook exports, delete legacy useCoaching

**Files:**
- Modify: `packages/web/src/lib/api/hooks/index.ts`
- Modify: `packages/web/src/lib/api/index.ts`
- Delete: `packages/web/src/lib/api/hooks/use-coaching.ts`

- [ ] **Step 1: Replace `hooks/index.ts`**

Overwrite `packages/web/src/lib/api/hooks/index.ts` with:

```typescript
export { useWorkout } from "./use-workout";
export { useWorkouts } from "./use-workouts";
export { useExercises } from "./use-exercises";
export { useTemplates } from "./use-templates";
export { usePrograms, useProgram } from "./use-programs";
export { useCoachingClients, useCoachingClient } from "./use-coaching-clients";
export { useCoachingInvites, usePublicInvite, useClaimInvite } from "./use-coaching-invites";
export { useCoachingRoles } from "./use-coaching-roles";
export { useAnalytics } from "./use-analytics";
export { useUser } from "./use-user";
export { usePreviousExercise } from "./use-previous-exercise";
export { useApiKeys } from "./use-api-keys";
```

- [ ] **Step 2: Replace `api/index.ts`**

Overwrite `packages/web/src/lib/api/index.ts` with:

```typescript
export type * from "./types";
export { queryKeys } from "./keys";
export { api, initApi } from "./client";
export {
  useWorkout,
  useWorkouts,
  useExercises,
  useTemplates,
  usePrograms,
  useProgram,
  useCoachingClients,
  useCoachingClient,
  useCoachingInvites,
  usePublicInvite,
  useClaimInvite,
  useCoachingRoles,
  useAnalytics,
  useUser,
  usePreviousExercise,
  useApiKeys,
} from "./hooks";
```

- [ ] **Step 3: Delete the legacy hook**

```bash
git rm packages/web/src/lib/api/hooks/use-coaching.ts
```

- [ ] **Step 4: Verify typecheck**

Run: `cd packages/web && pnpm exec tsc --noEmit`
Expected: errors only in `nav.tsx` (it imports the now-defunct stub `useUserRoles`). Other code clean.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/lib/api/hooks/index.ts packages/web/src/lib/api/index.ts
git commit -m "refactor(web): swap legacy useCoaching for plan-1-aligned hooks"
```

---

## Task 11: Shared component — status-pill

**Files:**
- Create: `packages/web/src/components/coaching/shared/status-pill.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/shared/status-pill.tsx`:

```typescript
import { cn } from "@/lib/utils"

const COLORS: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  paused: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  ended: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  pending: "bg-blue-500/15 text-blue-300 border-blue-500/30",
}

const LABELS: Record<string, string> = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
  pending: "Pending",
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const palette = COLORS[status] ?? COLORS.ended
  const label = LABELS[status] ?? status
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", palette, className)}>
      {label}
    </span>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/shared/status-pill.tsx
git commit -m "feat(web): add coaching StatusPill component"
```

---

## Task 12: Shared component — relative-time wrapper

**Files:**
- Create: `packages/web/src/components/coaching/shared/relative-time.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/shared/relative-time.tsx`:

```typescript
import { formatRelativeTime } from "@/lib/coaching/relative-time"

export function RelativeTime({ value, className }: { value: Date | string | null; className?: string }) {
  return <span className={className}>{formatRelativeTime(value)}</span>
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/shared/relative-time.tsx
git commit -m "feat(web): add RelativeTime display component"
```

---

## Task 13: client-card.tsx — roster card

**Files:**
- Create: `packages/web/src/components/coaching/client-card.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/client-card.tsx`:

```typescript
import { Link } from "@tanstack/react-router"
import type { ClientRosterRow } from "@/lib/api/types"
import { lastLoggedDotColor } from "@/lib/coaching/status-dot"
import { RelativeTime } from "./shared/relative-time"
import { StatusPill } from "./shared/status-pill"
import { cn } from "@/lib/utils"

const DOT_CLASS: Record<string, string> = {
  gray: "bg-zinc-500",
  green: "bg-emerald-400",
  amber: "bg-amber-400",
  red: "bg-red-400",
}

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("")
}

export function ClientCard({ row }: { row: ClientRosterRow }) {
  const dot = lastLoggedDotColor(row.lastLoggedAt)
  const { client, kpis, coachClient } = row
  const weeklyPct = kpis.weeklyCompletion.planned > 0
    ? Math.round(kpis.weeklyCompletion.ratio * 100)
    : 0
  const adherencePct = Math.round((kpis.adherence.current ?? 0) * 100)
  const rpe = kpis.avgRpe.current

  return (
    <Link
      to="/coaching/clients"
      className="block rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 transition-colors hover:bg-zinc-900 hover:border-zinc-700"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 text-sm font-semibold text-primary">
            {initials(client.name, client.email)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", DOT_CLASS[dot])} />
              <p className="font-semibold text-zinc-100">{client.name ?? client.email}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Last logged <RelativeTime value={row.lastLoggedAt} />
            </p>
          </div>
        </div>
        <StatusPill status={coachClient.status} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Kpi label="This wk" value={`${kpis.weeklyCompletion.completed}/${kpis.weeklyCompletion.planned}`} />
        <Kpi label="Adherence" value={`${adherencePct}%`} />
        <Kpi label="Avg RPE" value={rpe == null ? "—" : rpe.toFixed(1)} />
      </div>
    </Link>
  )
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-950/50 px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-zinc-100">{value}</p>
    </div>
  )
}
```

> NOTE: the `Link` `to` value is `/coaching/clients` for now — it will be replaced by `/coaching/clients/[id]` once Plan 3 lands the detail route. Leaving it pointing at the list is harmless; clicking re-renders the same page.

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/client-card.tsx
git commit -m "feat(web): add ClientCard for coach roster"
```

---

## Task 14: invite-card.tsx — pending invite card

**Files:**
- Create: `packages/web/src/components/coaching/invite-card.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/invite-card.tsx`:

```typescript
import { useState } from "react"
import { Copy, RotateCw, X, Check } from "lucide-react"
import type { Invite } from "@/lib/api/types"
import { useCoachingInvites } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { RelativeTime } from "./shared/relative-time"

function inviteLink(token: string): string {
  return `${window.location.origin}/coaching/invite/${token}`
}

export function InviteCard({ invite }: { invite: Invite }) {
  const { cancel, resend } = useCoachingInvites()
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    await navigator.clipboard.writeText(inviteLink(invite.token))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-amber-300/80">Pending invite</p>
          <p className="mt-0.5 font-semibold text-zinc-100">{invite.email}</p>
          <p className="text-xs text-muted-foreground">
            Sent <RelativeTime value={invite.createdAt} /> · expires <RelativeTime value={invite.expiresAt} />
          </p>
          {invite.message ? (
            <p className="mt-2 line-clamp-2 text-xs text-zinc-400 italic">“{invite.message}”</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy link"}
        </button>
        <button
          onClick={() => {
            resend.mutate(invite.id, {
              onSuccess: () => toast(`Invite resent to ${invite.email}`, "success"),
              onError: (e) => toast(`Could not resend: ${e.message}`, "error"),
            })
          }}
          disabled={resend.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <RotateCw className="h-3.5 w-3.5" />
          Resend
        </button>
        <button
          onClick={() => {
            if (!confirm(`Cancel invite to ${invite.email}?`)) return
            cancel.mutate(invite.id, {
              onSuccess: () => toast("Invite cancelled", "success"),
              onError: (e) => toast(`Could not cancel: ${e.message}`, "error"),
            })
          }}
          disabled={cancel.isPending}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-950/60 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/invite-card.tsx
git commit -m "feat(web): add InviteCard with copy/resend/cancel"
```

---

## Task 15: invite-modal.tsx — invite creation modal

**Files:**
- Create: `packages/web/src/components/coaching/invite-modal.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/invite-modal.tsx`:

```typescript
import { useState } from "react"
import { Dialog } from "@/components/ui/dialog"
import { useCoachingInvites } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { Copy, Send, Loader2 } from "lucide-react"

export function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { create } = useCoachingInvites()
  const { toast } = useToast()
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")

  function reset() {
    setEmail("")
    setMessage("")
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function submit(copyOnly: boolean) {
    if (!email) {
      toast("Email required", "error")
      return
    }
    create.mutate(
      { email: email.trim(), message: message.trim() },
      {
        onSuccess: async ({ link }) => {
          if (copyOnly) {
            await navigator.clipboard.writeText(link)
            toast("Invite link copied to clipboard", "success")
          } else {
            toast(`Invite sent to ${email}`, "success")
          }
          handleClose()
        },
        onError: (e) => toast(`Could not invite: ${e.message}`, "error"),
      },
    )
  }

  return (
    <Dialog open={open} onClose={handleClose} title="Invite a client">
      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Client email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="them@example.com"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Welcome note (optional)
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Excited to start working together…"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-[10px] text-muted-foreground">{message.length}/500</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-4">
        <button
          onClick={handleClose}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Cancel
        </button>
        <button
          onClick={() => submit(true)}
          disabled={create.isPending || !email}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
        >
          <Copy className="h-4 w-4" />
          Copy link instead
        </button>
        <button
          onClick={() => submit(false)}
          disabled={create.isPending || !email}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Send invite
        </button>
      </div>
    </Dialog>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/invite-modal.tsx
git commit -m "feat(web): add InviteModal for new coaching invites"
```

---

## Task 16: client-list.tsx — roster grid with filter chips + search

**Files:**
- Create: `packages/web/src/components/coaching/client-list.tsx`

- [ ] **Step 1: Write the component**

Create `packages/web/src/components/coaching/client-list.tsx`:

```typescript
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
```

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/components/coaching/client-list.tsx
git commit -m "feat(web): add ClientList with filters/search/grid"
```

---

## Task 17: /coaching/clients route

**Files:**
- Create: `packages/web/src/routes/_app/coaching/clients.tsx`

- [ ] **Step 1: Write the route**

Create `packages/web/src/routes/_app/coaching/clients.tsx`:

```typescript
import { createFileRoute } from "@tanstack/react-router"
import { ClientList } from "@/components/coaching/client-list"

export const Route = createFileRoute("/_app/coaching/clients")({
  component: ClientList,
})
```

- [ ] **Step 2: Regenerate the route tree (TanStack Router CLI runs via dev/build)**

The route tree is auto-generated. Run dev once to refresh it:

```bash
cd packages/web && pnpm dev
```

Once Vite reports it has started, `Ctrl+C`. Verify `packages/web/src/routeTree.gen.ts` was updated to reference the new route (search for "coaching/clients").

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/routes/_app/coaching/clients.tsx packages/web/src/routeTree.gen.ts
git commit -m "feat(web): add /coaching/clients route"
```

---

## Task 18: /coaching index — role-based redirect

**Files:**
- Modify: `packages/web/src/routes/_app/coaching/index.tsx`

- [ ] **Step 1: Replace the placeholder**

Overwrite `packages/web/src/routes/_app/coaching/index.tsx`:

```typescript
import { createFileRoute, Navigate } from "@tanstack/react-router"
import { useCoachingRoles } from "@/lib/api"

export const Route = createFileRoute("/_app/coaching/")({
  component: CoachingIndex,
})

function CoachingIndex() {
  const { isCoach, isClient, loading } = useCoachingRoles()

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (isCoach) return <Navigate to="/coaching/clients" />
  if (isClient) return <Navigate to="/dashboard" />

  return (
    <div className="mx-auto max-w-xl p-6 text-center">
      <h1 className="text-xl font-semibold">Coaching</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        You don't have an active coaching relationship yet.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        If a coach invited you, open the link they sent you to accept.
      </p>
    </div>
  )
}
```

> NOTE: redirecting clients to `/dashboard` for now — Plan 5 will introduce `/coaching/my-coach` and we'll re-point this. Keeping `/dashboard` is a safe placeholder; both routes are auth-gated and resolvable.

- [ ] **Step 2: Commit**

```bash
git add packages/web/src/routes/_app/coaching/index.tsx
git commit -m "feat(web): make /coaching redirect by coaching role"
```

---

## Task 19: Public invite landing — /coaching/invite/$token

**Files:**
- Create: `packages/web/src/routes/coaching.invite.$token.tsx`
- Modify: `packages/web/src/routes/index.tsx` (post-auth redirect must honor a pending claim)

- [ ] **Step 1: Write the route**

Create `packages/web/src/routes/coaching.invite.$token.tsx`:

```typescript
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Dumbbell, Loader2, AlertTriangle } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { usePublicInvite, useClaimInvite } from "@/lib/api"
import { useEffect, useState } from "react"

export const Route = createFileRoute("/coaching/invite/$token")({
  component: InviteLandingPage,
})

function InviteLandingPage() {
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const lookup = usePublicInvite(token)
  const claim = useClaimInvite()
  const [error, setError] = useState<string | null>(null)

  // Auto-claim on return from sign-in if a flag was set
  useEffect(() => {
    if (!isAuthenticated) return
    const pending = sessionStorage.getItem("pending_invite_claim")
    if (pending === token) {
      sessionStorage.removeItem("pending_invite_claim")
      claim.mutate(token, {
        onSuccess: () => navigate({ to: "/dashboard" }),
        onError: (e) => setError(e.message),
      })
    }
  }, [isAuthenticated, token, claim, navigate])

  function handleAccept() {
    if (!isAuthenticated) {
      sessionStorage.setItem("pending_invite_claim", token)
      navigate({ to: "/" })
      return
    }
    claim.mutate(token, {
      onSuccess: () => navigate({ to: "/dashboard" }),
      onError: (e) => setError(e.message),
    })
  }

  function handleDecline() {
    navigate({ to: "/" })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Dumbbell className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">Skwotty</span>
        </div>

        {lookup.isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : lookup.error ? (
          <InviteError message={lookup.error.message} />
        ) : lookup.data ? (
          <>
            <p className="text-sm text-muted-foreground">You've been invited:</p>
            <h1 className="mt-1 text-xl font-semibold text-zinc-100">
              {lookup.data.coach.name ?? lookup.data.coach.email} wants to coach you
            </h1>
            {lookup.data.invite.message ? (
              <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Welcome note</p>
                <p className="mt-1 text-sm text-zinc-200 whitespace-pre-wrap">
                  {lookup.data.invite.message}
                </p>
              </div>
            ) : null}
            {error ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-sm text-red-300">
                <AlertTriangle className="h-4 w-4 mt-0.5" />
                <span>{error}</span>
              </div>
            ) : null}
            <div className="mt-6 flex gap-2">
              <button
                onClick={handleDecline}
                disabled={claim.isPending}
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
              >
                Decline
              </button>
              <button
                onClick={handleAccept}
                disabled={claim.isPending}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {claim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Accept
              </button>
            </div>
            {!isAuthenticated ? (
              <p className="mt-3 text-center text-xs text-muted-foreground">
                You'll be asked to sign in first. We'll bring you back here to confirm.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}

function InviteError({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" /> Invite unavailable
      </div>
      <p className="mt-1 text-red-300/80">{message}</p>
    </div>
  )
}
```

- [ ] **Step 2: Update the landing page to redirect to the invite URL after auth**

In `packages/web/src/routes/index.tsx`, find the post-auth redirect block (around line 80-85):

```typescript
  useEffect(() => {
    if (isAuthenticated && !isProxyRequest) {
      navigate({ to: "/dashboard" })
    }
  }, [isAuthenticated, isProxyRequest, navigate])
```

Replace it with:

```typescript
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
```

> NOTE: we deliberately do NOT clear `pending_invite_claim` here — the invite landing page's auto-claim effect reads it, claims, then clears it.

- [ ] **Step 3: Regenerate route tree**

```bash
cd packages/web && pnpm dev
```
Wait for Vite to print the URL, then `Ctrl+C`. Verify `routeTree.gen.ts` now references `coaching/invite/$token`.

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/routes/coaching.invite.$token.tsx packages/web/src/routes/index.tsx packages/web/src/routeTree.gen.ts
git commit -m "feat(web): add public /coaching/invite/[token] landing + post-auth redirect"
```

---

## Task 20: Sidebar — wire real coaching-roles visibility

**Files:**
- Modify: `packages/web/src/components/layout/nav.tsx`

- [ ] **Step 1: Replace the stub useUserRoles**

In `packages/web/src/components/layout/nav.tsx`:

Find lines 39-39 (existing imports of `queryKeys, api`) and add the new hook import. Replace:

```typescript
import { queryKeys, api } from "@/lib/api"
```

with:

```typescript
import { queryKeys, api, useCoachingRoles } from "@/lib/api"
```

Then **delete** the `useUserRoles` function entirely (lines 59-68) and **replace** the `useNavItems` function (lines 70-80) with:

```typescript
function useNavItems() {
  const roles = useCoachingRoles()
  return baseNavItems.filter((item) => {
    if (!item.roleKey) return true
    if (item.roleKey === "coaching") return roles.isCoach || roles.isClient
    if (item.roleKey === "program") return roles.isClient
    return true
  })
}
```

The result: `useUserRoles` no longer exists in the file; `useNavItems` now consumes `useCoachingRoles` (real data) instead of the stub.

- [ ] **Step 2: Verify typecheck**

Run: `cd packages/web && pnpm exec tsc --noEmit`
Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add packages/web/src/components/layout/nav.tsx
git commit -m "feat(web): wire sidebar coaching visibility to real role check"
```

---

## Task 21: Manual smoke test in dev server

This task is verification-only — no commits unless something breaks and needs a fix.

- [ ] **Step 1: Start dev server**

```bash
cd packages/web && pnpm dev
```

- [ ] **Step 2: As a coach, exercise the roster flow**

Sign in as a user marked `isCoach=true` (use Settings to flip the flag, or set it via the API for a test account). Then:

1. Confirm the "Coaching" sidebar entry is visible.
2. Visit `/coaching` — should redirect to `/coaching/clients`.
3. Empty-state should render: "No clients yet" with an Invite button.
4. Click "Invite client" → modal opens.
5. Enter an email, optionally a welcome note, click "Copy link instead" → toast confirms, modal closes, pending invite card appears in the grid with the email and "Sent just now".
6. Open a new browser/incognito session, paste the copied link → public landing page shows the coach's name + welcome note.
7. Sign in as a different user in that session → on return, invite auto-claims and redirects to `/dashboard`. Confirm the pending invite card disappears for the coach (refetch happens via the invalidate).
8. Test the Resend and Cancel buttons against another fresh invite.

- [ ] **Step 3: As a client, confirm visibility**

Stay signed in as the user from step 7 (the client who claimed). Confirm:

1. Sidebar shows "Coaching" because `my-coach` returns 200.
2. Visiting `/coaching` redirects to `/dashboard` (placeholder — Plan 5 changes this).

- [ ] **Step 4: If anything broke, fix forward**

Any TypeScript errors, runtime errors, or UI defects → fix in a new commit titled `fix(web): ...` rather than editing the task commits. Per the status doc, commits-per-task are pre-authorized within a single plan.

---

## Task 22: CHANGELOG + final commit

**Files:**
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Inspect current CHANGELOG.md format**

Run: `head -40 CHANGELOG.md` and note the latest version header.

- [ ] **Step 2: Add a new entry**

Add a new section at the top of `CHANGELOG.md` (immediately under the title) following the existing format. Example structure (adjust version to be the next patch bump from the most recent header):

```markdown
## v0.X.Y — 2026-05-13

### Added
- Coach roster page at `/coaching/clients` with filter chips, search, and KPI cards per client.
- Invite modal for sending new client invites; supports "send email" and "copy link instead".
- Pending invite cards with resend, copy-link, and cancel actions.
- Public invite landing at `/coaching/invite/[token]` with accept/decline; auto-claims on return from sign-in.
- Sidebar "Coaching" entry now reflects real coach/client roles via `useCoachingRoles`.

### Changed
- `services.ts` coaching namespace now hits real `/v1/coaching/*` endpoints (replaces stubs).
- Legacy `useCoaching` hook split into `useCoachingClients`, `useCoachingInvites`, `useCoachingRoles`.
```

- [ ] **Step 3: Commit**

```bash
git add CHANGELOG.md
git commit -m "chore: log coach roster + invite UI in CHANGELOG"
```

---

## Done

At this point the branch `feat/coaching-foundation` has Plan 1 + Plan 2 stacked (≈ 18 + 22 commits). Per the user's standing instruction, do not push or merge without explicit ask.

Suggested next moves to surface to the user:
1. Optionally run `pnpm exec tsc --noEmit` and `pnpm test` at the repo root to confirm everything is green before they review.
2. Confirm whether to proceed to Plan 3 (client detail page shell + tabs scaffolding) or pause to merge what's accumulated.
