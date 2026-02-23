import { usePluginManager } from "@/plugins/context"

export function PluginView({ viewId }: { viewId: string }) {
  const { views } = usePluginManager()
  const view = views.find((v) => v.id === viewId)

  if (!view) {
    return (
      <div className="flex items-center justify-center p-8 text-muted-foreground">
        Plugin view not found.
      </div>
    )
  }

  const Component = view.component()
  return <Component />
}
