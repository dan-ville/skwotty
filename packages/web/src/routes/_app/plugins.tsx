import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"
import { PluginBrowser } from "@/components/plugins/PluginBrowser"
import { PluginSettings } from "@/components/plugins/PluginSettings"

export const Route = createFileRoute("/_app/plugins")({
  component: PluginsPage,
})

type Tab = "browse" | "installed"

function PluginsPage() {
  const [tab, setTab] = useState<Tab>("browse")

  return (
    <div className="mx-auto max-w-2xl p-6 space-y-6">
      <h1 className="text-2xl font-bold">Plugins</h1>

      <div className="flex gap-2">
        <button
          onClick={() => setTab("browse")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === "browse" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
          }`}
        >
          Browse
        </button>
        <button
          onClick={() => setTab("installed")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === "installed" ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
          }`}
        >
          Installed
        </button>
      </div>

      {tab === "browse" ? <PluginBrowser /> : <PluginSettings />}
    </div>
  )
}
