import { createFileRoute } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/coaching/programs/$id")({
  component: CoachingProgramPage,
})

function CoachingProgramPage() {
  const { id } = Route.useParams()
  return <div>Coaching Program {id} — placeholder</div>
}
