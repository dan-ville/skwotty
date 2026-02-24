import { createFileRoute } from "@tanstack/react-router"
import { MigrationWizard } from "@/components/migration/MigrationWizard"

export const Route = createFileRoute("/migrate")({
  component: MigratePage,
})

function MigratePage() {
  return (
    <div className="min-h-screen bg-background text-foreground p-6">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Migrate to Skwotty</h1>
          <p className="text-sm text-muted-foreground">
            Import your data from the old server into your local app
          </p>
        </div>

        <MigrationWizard />

        <p className="text-center text-xs text-muted-foreground">
          Your data will be stored locally on this device.
          Enable sync later in Settings to access it on other devices.
        </p>
      </div>
    </div>
  )
}
