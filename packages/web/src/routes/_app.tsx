import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, BottomNav, TopBar } from "@/components/layout/nav"
import { ToastProvider } from "@/components/ui/toast"
import { CommandPalette } from "@/components/plugins/CommandPalette"
import { PluginManagerProvider } from "@/plugins/context"
import { createRemoteServices } from "@/lib/services"
import { useAuth } from "@/lib/auth-context"
import { initApi } from "@/lib/api"
import { useState, useEffect } from "react"
import type { LocalServices } from "@/lib/services"

export const Route = createFileRoute("/_app")({
  beforeLoad: () => {
    initApi()
  },
  component: AppLayout,
})

function AppLayout() {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: "/" })
    }
  }, [isAuthenticated, navigate])

  if (!isAuthenticated) return null

  return <AuthenticatedApp />
}

function AuthenticatedApp() {
  const [services] = useState<LocalServices>(() => createRemoteServices())

  return (
    <PluginManagerProvider services={services}>
      <AppShell />
    </PluginManagerProvider>
  )
}

function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate({ to: "/" })
  }

  return (
    <ToastProvider>
      <SidebarProvider>
        <AppSidebar
          user={{ name: user?.name || user?.email || "User", email: user?.email }}
          onLogout={handleLogout}
        />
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
