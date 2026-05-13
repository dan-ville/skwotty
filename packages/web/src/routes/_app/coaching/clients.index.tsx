import { createFileRoute } from "@tanstack/react-router"
import { ClientList } from "@/components/coaching/client-list"

export const Route = createFileRoute("/_app/coaching/clients/")({
  component: ClientList,
})
