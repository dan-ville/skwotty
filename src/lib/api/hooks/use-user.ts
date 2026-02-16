import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { UserSettings } from "../types";

export function useUser() {
  const queryClient = useQueryClient();

  const query = useQuery<UserSettings>({
    queryKey: queryKeys.user.settings,
    queryFn: () => api.user.getSettings(),
  });

  const updateSettings = useMutation({
    mutationFn: (data: Partial<UserSettings>) =>
      api.user.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.user.settings });
    },
  });

  const changePassword = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      api.user.changePassword(data),
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    updateSettings,
    changePassword,
  };
}
