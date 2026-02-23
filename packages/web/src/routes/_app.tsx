import { createFileRoute, Outlet } from "@tanstack/react-router"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, BottomNav, TopBar } from "@/components/layout/nav"
import { ToastProvider } from "@/components/ui/toast"
import { getDatabase } from "@/lib/database"
import { getDeviceUserId } from "@/lib/device-user"
import { initApi } from "@/lib/api"

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    await getDatabase(getDeviceUserId())
    initApi()
  },
  component: AppLayout,
})

function AppLayout() {
  return (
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
    </ToastProvider>
  )
}
