import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ClientRosterRow, ClientDetail } from "../types"

export function useCoachingClients() {
  const queryClient = useQueryClient()

  const query = useQuery<ClientRosterRow[]>({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => api.coaching.listClients(),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["coaching"] })
  }

  const pause = useMutation({
    mutationFn: (clientId: string) => api.coaching.pauseClient(clientId),
    onSuccess: invalidate,
  })

  const resume = useMutation({
    mutationFn: (clientId: string) => api.coaching.resumeClient(clientId),
    onSuccess: invalidate,
  })

  const end = useMutation({
    mutationFn: (clientId: string) => api.coaching.endClient(clientId),
    onSuccess: invalidate,
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    pause,
    resume,
    end,
  }
}

export function useCoachingClient(clientId: string | undefined) {
  return useQuery<ClientDetail>({
    queryKey: clientId ? queryKeys.coaching.clientDetail(clientId) : ["coaching", "clients", "none"],
    queryFn: () => api.coaching.getClientDetail(clientId!),
    enabled: !!clientId,
  })
}
