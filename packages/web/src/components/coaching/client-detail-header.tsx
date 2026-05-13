import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, MoreVertical, Pause, Play, X } from "lucide-react"
import type { ClientDetail } from "@/lib/api/types"
import { useCoachingClients } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { StatusPill } from "./shared/status-pill"
import { RelativeTime } from "./shared/relative-time"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"

function initials(name: string | null, email: string): string {
  const src = name?.trim() || email
  return src.split(/\s+|@/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("")
}

export function ClientDetailHeader({ detail }: { detail: ClientDetail }) {
  const { pause, resume, end } = useCoachingClients()
  const { toast } = useToast()
  const [acting, setActing] = useState(false)
  const { client, coachClient } = detail

  function handlePause() {
    setActing(true)
    pause.mutate(client.id, {
      onSuccess: () => toast("Coaching paused", "success"),
      onError: (e) => toast(`Could not pause: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleResume() {
    setActing(true)
    resume.mutate(client.id, {
      onSuccess: () => toast("Coaching resumed", "success"),
      onError: (e) => toast(`Could not resume: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  function handleEnd() {
    if (!confirm(`End coaching relationship with ${client.name ?? client.email}? This archives the program.`)) return
    setActing(true)
    end.mutate(client.id, {
      onSuccess: () => toast("Coaching ended", "success"),
      onError: (e) => toast(`Could not end: ${e.message}`, "error"),
      onSettled: () => setActing(false),
    })
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
      <div className="flex items-center gap-3">
        <Link to="/coaching/clients" className="rounded-md p-1 text-muted-foreground hover:bg-zinc-800 hover:text-foreground">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-primary">
          {initials(client.name, client.email)}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-zinc-100">{client.name ?? client.email}</h1>
            <StatusPill status={coachClient.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Coaching since <RelativeTime value={coachClient.acceptedAt ?? coachClient.createdAt} />
          </p>
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            disabled={acting}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 transition-colors hover:bg-zinc-800 disabled:opacity-50"
            aria-label="More actions"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {coachClient.status === "active" ? (
            <DropdownMenuItem onClick={handlePause}>
              <Pause className="mr-2 h-4 w-4" /> Pause coaching
            </DropdownMenuItem>
          ) : coachClient.status === "paused" ? (
            <DropdownMenuItem onClick={handleResume}>
              <Play className="mr-2 h-4 w-4" /> Resume coaching
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleEnd} className="text-destructive focus:text-destructive">
            <X className="mr-2 h-4 w-4" /> End relationship
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
