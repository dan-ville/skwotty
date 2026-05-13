import { useQuery } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import { api } from "../client"

export type CoachingRoles = {
  isCoach: boolean
  isClient: boolean
  loading: boolean
}

export function useCoachingRoles(): CoachingRoles {
  const settings = useQuery({
    queryKey: queryKeys.user.settings,
    queryFn: () => api.user.getSettings(),
    staleTime: 30_000,
  })

  // my-coach 404s gracefully (returns null) when the user is not a client of anyone.
  const myCoach = useQuery({
    queryKey: queryKeys.coaching.myCoach,
    queryFn: () => api.coaching.getMyCoach(),
    staleTime: 30_000,
  })

  return {
    isCoach: !!settings.data?.isCoach,
    isClient: !!myCoach.data,
    loading: settings.isLoading || myCoach.isLoading,
  }
}
