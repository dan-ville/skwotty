import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { ClientRosterRow, ClientDetail, ClientHistoryResponse } from "../types"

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
  const queryClient = useQueryClient()

  const query = useQuery<ClientDetail>({
    queryKey: clientId ? queryKeys.coaching.clientDetail(clientId) : ["coaching", "clients", "none"],
    queryFn: () => api.coaching.getClientDetail(clientId!),
    enabled: !!clientId,
  })

  const updateNotes = useMutation({
    mutationFn: (notes: string) => api.coaching.updateClientNotes(clientId!, notes),
    onSuccess: () => {
      if (!clientId) return
      queryClient.invalidateQueries({ queryKey: queryKeys.coaching.clientDetail(clientId) })
    },
  })

  return { ...query, updateNotes }
}

export function useClientHistory(clientId: string | undefined) {
  return useQuery<ClientHistoryResponse>({
    queryKey: clientId ? queryKeys.coaching.clientHistory(clientId) : ["coaching", "clients", "none", "history"],
    queryFn: () => api.coaching.getClientHistory(clientId!),
    enabled: !!clientId,
  })
}
