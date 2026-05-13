import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"
import type { InviteList, Invite, PublicInviteLookup, ClaimInviteResult } from "../types"

export function useCoachingInvites() {
  const queryClient = useQueryClient()

  const query = useQuery<InviteList>({
    queryKey: queryKeys.coaching.invites,
    queryFn: () => api.coaching.listInvites(),
  })

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["coaching"] })
  }

  const create = useMutation({
    mutationFn: (input: { email: string; message?: string }) => api.coaching.createInvite(input),
    onSuccess: invalidate,
  })

  const cancel = useMutation({
    mutationFn: (id: string) => api.coaching.cancelInvite(id),
    onSuccess: invalidate,
  })

  const resend = useMutation({
    mutationFn: (id: string) => api.coaching.resendInvite(id),
    onSuccess: invalidate,
  })

  return {
    sent: (query.data?.sent ?? []) as Invite[],
    received: (query.data?.received ?? []) as Invite[],
    isLoading: query.isLoading,
    error: query.error,
    create,
    cancel,
    resend,
  }
}

export function usePublicInvite(token: string | undefined) {
  return useQuery<PublicInviteLookup>({
    queryKey: token ? queryKeys.coaching.publicInvite(token) : ["coaching", "public-invite", "none"],
    queryFn: () => api.coaching.lookupPublicInvite(token!),
    enabled: !!token,
    retry: false,
  })
}

export function useClaimInvite() {
  const queryClient = useQueryClient()
  return useMutation<ClaimInviteResult, Error, string>({
    mutationFn: (token: string) => api.coaching.claimInvite(token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] })
      queryClient.invalidateQueries({ queryKey: queryKeys.user.settings })
    },
  })
}
