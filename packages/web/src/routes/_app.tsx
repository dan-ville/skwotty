import { createFileRoute, Outlet } from "@tanstack/react-router"

export const Route = createFileRoute("/_app")({
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="flex min-h-screen">
      {/* Navigation component will be migrated in Task 6 */}
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
