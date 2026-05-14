import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { useCoachingClient } from "@/lib/api"
import { ClientDetailHeader } from "@/components/coaching/client-detail-header"
import { ClientKpiStrip } from "@/components/coaching/client-kpi-strip"
import { ClientDetailTabs, type TabKey } from "@/components/coaching/client-detail-tabs"
import { ProgramBuilderSidebar } from "@/components/coaching/program-calendar/program-builder-sidebar"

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

  // Selected program workout + drawer collapse state live at the page level so the
  // right sidebar (fixed to the viewport) can reserve space via right padding on
  // the page container. Only relevant on the Program tab.
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const showSidebar = tab === "program"
  // Persistent sidebar is lg+ only; below lg the workout opens as a bottom Drawer
  // so no page padding is needed there.
  const sidebarPadding = showSidebar
    ? sidebarCollapsed
      ? "lg:pr-[4.5rem]"
      : "lg:pr-[29.5rem] xl:pr-[33.5rem]"
    : ""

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

  const program = detail.data.program

  return (
    <>
      <div className={`p-4 md:p-6 ${sidebarPadding}`}>
        <ClientDetailHeader detail={detail.data} />
        <div className="mt-6">
          <ClientKpiStrip kpis={detail.data.kpis} />
        </div>
        <ClientDetailTabs
          detail={detail.data}
          tab={tab}
          onTabChange={setTab}
          selectedWorkoutId={selectedWorkoutId}
          onSelectWorkout={setSelectedWorkoutId}
        />
      </div>

      {showSidebar && program ? (
        <ProgramBuilderSidebar
          programId={program.id}
          selectedWorkoutId={selectedWorkoutId}
          onDeselect={() => setSelectedWorkoutId(null)}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        />
      ) : null}
    </>
  )
}
