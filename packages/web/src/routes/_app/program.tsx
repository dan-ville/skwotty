import { createFileRoute } from "@tanstack/react-router"
import { ProgramView } from "@/components/coaching/client-side/program-view"

export const Route = createFileRoute("/_app/program")({
  component: ProgramView,
})
