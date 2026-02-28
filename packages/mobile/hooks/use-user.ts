import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getServices } from "../lib/services";
import { useUserId } from "../lib/user-context";
import { queryKeys } from "../lib/query-keys";
import type { UpdateSettingsDto } from "@skwotty/core";

export function useUser() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  const services = getServices();

  const settings = useQuery({
    queryKey: queryKeys.user.settings,
    queryFn: () => services.user.getSettings(userId),
  });

  const updateSettings = useMutation({
    mutationFn: (input: UpdateSettingsDto) =>
      services.user.updateSettings(userId, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.user.settings });
    },
  });

  return {
    settings: settings.data,
    isLoading: settings.isLoading,
    updateSettings,
  };
}
