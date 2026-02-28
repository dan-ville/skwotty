import { QueryClient, QueryKey } from "@tanstack/react-query";

export function optimistic<TData, TVariables>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: (old: TData, variables: TVariables) => TData,
  options?: { invalidate?: QueryKey[] }
) {
  return {
    onMutate: async (variables: TVariables) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TData>(queryKey);
      queryClient.setQueryData<TData>(queryKey, (old) =>
        !old ? old : updater(old, variables)
      );
      return { previous };
    },
    onError: (
      _err: unknown,
      _vars: TVariables,
      context: { previous?: TData } | undefined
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
