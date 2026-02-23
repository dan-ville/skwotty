import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Generates the 5-step optimistic update callbacks (onMutate, onError, onSettled)
 * for a TanStack Query mutation. Reduces ~15 lines of boilerplate to a single spread.
 *
 * Usage:
 *   useMutation({
 *     mutationFn: ...,
 *     ...optimistic(queryClient, key, (old, vars) => updatedData),
 *   })
 */
export function optimistic<TData, TVariables>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: (old: TData, variables: TVariables) => TData,
  options?: {
    invalidate?: QueryKey[];
  },
) {
  return {
    onMutate: async (variables: TVariables) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TData>(queryKey);
      queryClient.setQueryData<TData>(queryKey, (old) => {
        if (!old) return old;
        return updater(old, variables);
      });
      return { previous };
    },
    onError: (
      _err: Error,
      _vars: TVariables,
      context: { previous?: TData } | undefined,
    ) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
      if (options?.invalidate) {
        for (const key of options.invalidate) {
          queryClient.invalidateQueries({ queryKey: key });
        }
      }
    },
  };
}
