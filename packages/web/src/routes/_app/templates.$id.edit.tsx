import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/templates/$id/edit")({
  component: TemplateEditPage,
})

function TemplateEditPage() {
  const { id } = Route.useParams()
  return <div>Edit Template {id} — placeholder</div>
}
