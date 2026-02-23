import { createFileRoute, Outlet } from "@tanstack/react-router"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, BottomNav, TopBar } from "@/components/layout/nav"
import { ToastProvider } from "@/components/ui/toast"
import { CommandPalette } from "@/components/plugins/CommandPalette"
import { PluginManagerProvider } from "@/plugins/context"
import { createLocalServices } from "@/lib/services"
import { getDatabase, getSQLocal } from "@/lib/database"
import { getDeviceUserId } from "@/lib/device-user"
import { initApi } from "@/lib/api"
import { useState, useEffect } from "react"
import type { LocalServices } from "@/lib/services"

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    await getDatabase(getDeviceUserId())
    initApi()
  },
  component: AppLayout,
})

function AppLayout() {
  const [services, setServices] = useState<LocalServices | null>(null)

  useEffect(() => {
    const sq = getSQLocal()
    if (sq) {
      setServices(createLocalServices(sq, getDeviceUserId()))
    }
  }, [])

  if (!services) return null

  return (
    <PluginManagerProvider services={services}>
      <ToastProvider>
        <SidebarProvider>
          <AppSidebar user={{ name: "Local User" }} />
          <div className="flex flex-1 flex-col">
            <TopBar />
            <main className="flex-1 pb-20 md:pb-0">
              <Outlet />
            </main>
            <BottomNav />
          </div>
        </SidebarProvider>
        <CommandPalette />
      </ToastProvider>
    </PluginManagerProvider>
  )
}
