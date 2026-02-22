import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/program/$id")({
  component: ProgramPage,
})

function ProgramPage() {
  const { id } = Route.useParams()
  return <div>Program {id} — placeholder</div>
}
