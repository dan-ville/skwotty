import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { queryKeys } from "../keys";
import { api } from "../client";
import type { UserSettings, OneRepMaxEntry } from "../types";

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

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    updateSettings,
  };
}

// Lists the user's manual 1RM overrides (no exerciseIds filter → manual only).
// Useful for the settings page; for live-workout hint resolution use
// useOneRepMaxes(exerciseIds) which also includes auto-derived PRs.
export function useManualOneRepMaxes() {
  const queryClient = useQueryClient()
  const query = useQuery<OneRepMaxEntry[]>({
    queryKey: queryKeys.user.oneRepMaxes(),
    queryFn: () => api.user.getOneRepMaxes(),
  })

  const upsert = useMutation({
    mutationFn: ({ exerciseId, weight }: { exerciseId: string; weight: number }) =>
      api.user.setOneRepMax(exerciseId, weight),
    onSuccess: () => {
      // Invalidate all 1RM caches — the filtered variants used by live workouts
      // need to pick up the new manual override.
      queryClient.invalidateQueries({ queryKey: ["user", "one-rep-maxes"] })
    },
  })

  const remove = useMutation({
    mutationFn: (exerciseId: string) => api.user.deleteOneRepMax(exerciseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", "one-rep-maxes"] })
    },
  })

  return { data: query.data ?? [], isLoading: query.isLoading, upsert, remove }
}

// Resolves the user's active 1RM per exercise (manual override + auto-derive).
// Returns a Map<exerciseId, OneRepMaxEntry> for cheap lookup in render code.
// When `exerciseIds` is empty or undefined, the query is disabled.
export function useOneRepMaxes(exerciseIds: string[] | undefined) {
  const sorted = useMemo(
    () => (exerciseIds && exerciseIds.length > 0 ? [...exerciseIds].sort() : []),
    [exerciseIds],
  );
  const query = useQuery<OneRepMaxEntry[]>({
    queryKey: queryKeys.user.oneRepMaxes(sorted),
    queryFn: () => api.user.getOneRepMaxes(sorted),
    enabled: sorted.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const map = useMemo(() => {
    const m = new Map<string, OneRepMaxEntry>();
    for (const entry of query.data ?? []) m.set(entry.exerciseId, entry);
    return m;
  }, [query.data]);

  return { map, isLoading: query.isLoading, error: query.error };
}
