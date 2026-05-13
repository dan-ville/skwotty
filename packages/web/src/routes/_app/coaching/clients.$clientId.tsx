import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { useCoachingClient } from "@/lib/api"
import { ClientDetailHeader } from "@/components/coaching/client-detail-header"
import { ClientKpiStrip } from "@/components/coaching/client-kpi-strip"
import { ClientDetailTabs, type TabKey } from "@/components/coaching/client-detail-tabs"

const tabSchema = z.object({
  tab: z.enum(["program", "progress", "history", "notes", "settings"]).optional().catch("program"),
})

export const Route = createFileRoute("/_app/coaching/clients/$clientId")({
  validateSearch: tabSchema,
  component: ClientDetailPage,
})

function ClientDetailPage() {
  const { clientId } = Route.useParams()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const detail = useCoachingClient(clientId)
  const tab: TabKey = (search.tab ?? "program") as TabKey

  function setTab(next: TabKey) {
    navigate({ search: { tab: next } })
  }

  if (detail.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (detail.error || !detail.data) {
    return (
      <div className="mx-auto max-w-3xl p-4 md:p-6">
        <div className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
          {detail.error?.message ?? "Client not found"}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <ClientDetailHeader detail={detail.data} />
      <div className="mt-6">
        <ClientKpiStrip kpis={detail.data.kpis} />
      </div>
      <ClientDetailTabs detail={detail.data} tab={tab} onTabChange={setTab} />
    </div>
  )
}
