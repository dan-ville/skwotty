import { createFileRoute, Outlet } from "@tanstack/react-router"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, BottomNav, TopBar } from "@/components/layout/nav"
import { ToastProvider } from "@/components/ui/toast"

export const Route = createFileRoute("/_app")({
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
