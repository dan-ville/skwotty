import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { CoachClient, InvitesData } from "../types";

export function useCoaching() {
  const queryClient = useQueryClient();

  const clientsQuery = useQuery<CoachClient[]>({
    queryKey: queryKeys.coaching.clients,
    queryFn: () => api.coaching.listClients(),
  });

  const invitesQuery = useQuery<InvitesData>({
    queryKey: queryKeys.coaching.invites,
    queryFn: () => api.coaching.getInvites(),
  });

  const invite = useMutation({
    mutationFn: (email: string) => api.coaching.invite(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
  });

  const accept = useMutation({
    mutationFn: (id: string) => api.coaching.acceptInvite(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.user.roles });
    },
  });

  const decline = useMutation({
    mutationFn: (id: string) => api.coaching.declineInvite(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
  });

  const resend = useMutation({
    mutationFn: (email: string) => api.coaching.invite(email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
  });

  return {
    clients: clientsQuery.data ?? [],
    invites: invitesQuery.data,
    isLoading: clientsQuery.isLoading,
    invite,
    accept,
    decline,
    resend,
  };
}
