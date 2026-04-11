import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router"
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar, BottomNav, TopBar } from "@/components/layout/nav"
import { ToastProvider } from "@/components/ui/toast"
import { CommandPalette } from "@/components/plugins/CommandPalette"
import { PluginManagerProvider } from "@/plugins/context"
import { createRemoteServices, isAuthenticated } from "@/lib/services"
import { initApi } from "@/lib/api"
import { useState, useEffect } from "react"
import type { LocalServices } from "@/lib/services"

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    initApi()
    // Allow the account page without auth (it handles login)
    if (location.pathname === "/account") return
    // Redirect to account page if not authenticated
    if (!isAuthenticated()) {
      throw new Error("REDIRECT_TO_ACCOUNT")
    }
  },
  onError: () => {
    // TanStack Router catches beforeLoad errors — redirect to /account
    window.location.href = "/account"
  },
  component: AppLayout,
})

function AppLayout() {
  const [services] = useState<LocalServices>(() => createRemoteServices())

  return (
    <PluginManagerProvider services={services}>
      <AppShell />
    </PluginManagerProvider>
  )
}

function AppShell() {
  const userJson = typeof window !== "undefined" ? localStorage.getItem("skwotty_user") : null
  const user = userJson ? JSON.parse(userJson) : null

  return (
    <ToastProvider>
      <SidebarProvider>
        <AppSidebar user={{ name: user?.name || user?.email || "User", email: user?.email }} />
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
