import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useUserId } from "../lib/user-context"
import { getServices } from "../lib/services"
import { queryKeys } from "../lib/query-keys"

export function usePrograms() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const { programs } = getServices()

  const query = useQuery({
    queryKey: queryKeys.programs.all,
    queryFn: () => programs.list(userId),
  })

  const create = useMutation({
    mutationFn: (input: any) => programs.create(userId, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  const remove = useMutation({
    mutationFn: (id: string) => programs.delete(userId, id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all })
    },
  })

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
  }
}
