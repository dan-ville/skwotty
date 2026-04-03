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
import { SyncProvider, useSync } from "@/lib/sync/sync-context"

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
      <SyncProvider>
        <AppShell />
      </SyncProvider>
    </PluginManagerProvider>
  )
}

function AppShell() {
  const { account } = useSync()
  const user = account
    ? { name: account.name || account.email, email: account.email }
    : { name: "Local User" }

  return (
    <ToastProvider>
      <SidebarProvider>
        <AppSidebar user={user} />
        <div className="flex flex-1 flex-col">
          <TopBar />
          <main className="flex-1 pb-20 md:pb-0 overflow-x-hidden">
            <Outlet />
          </main>
          <BottomNav />
        </div>
      </SidebarProvider>
      <CommandPalette />
    </ToastProvider>
  )
}
