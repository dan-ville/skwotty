import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function useCoaching() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { coaching } = getServices()

  const clients = useQuery({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => coaching.listClients(userId),
  })

  const invites = useQuery({
    queryKey: queryKeys.coaching.invites,
    queryFn: () => coaching.listInvites(userId),
  })

  const invite = useMutation({
    mutationFn: (email: string) => coaching.inviteClient(userId, { email }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clients })
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  const accept = useMutation({
    mutationFn: (inviteId: string) => coaching.acceptInvite(userId, inviteId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clients })
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  const decline = useMutation({
    mutationFn: (inviteId: string) => coaching.declineInvite(userId, inviteId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.invites })
    },
  })

  return {
    clients: clients.data ?? [],
    invites: invites.data ?? { sent: [], received: [] },
    isLoading: clients.isLoading || invites.isLoading,
    invite,
    accept,
    decline,
  }
}
