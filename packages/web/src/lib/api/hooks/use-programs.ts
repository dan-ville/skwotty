import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { queryKeys } from "../keys";
import { api } from "../client";
import type {
  ProgramDetail,
  CreateProgramInput,
  UpdateProgramInput,
} from "../types";

export function usePrograms() {
  const queryClient = useQueryClient();
  const router = useRouter();

  const query = useQuery<ProgramDetail[]>({
    queryKey: queryKeys.programs.all,
    queryFn: () => api.programs.list(),
  });

  const create = useMutation({
    mutationFn: (input: CreateProgramInput) => api.programs.create(input),
    onSuccess: (program) => {
      router.navigate({ to: "/coaching/programs/$id", params: { id: program.id } });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.programs.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.programs.all });
    },
  });

  const startWorkout = useMutation({
    mutationFn: ({
      programId,
      programWorkoutId,
    }: {
      programId: string;
      programWorkoutId: string;
    }) => api.programs.startWorkout(programId, programWorkoutId),
    onSuccess: (workout) => {
      router.navigate({ to: "/workout/$id/live", params: { id: workout.id } });
    },
  });

  return {
    data: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    create,
    remove,
    startWorkout,
  };
}

export function useProgram(id: string) {
  const queryClient = useQueryClient();

  const query = useQuery<ProgramDetail>({
    queryKey: queryKeys.programs.detail(id),
    queryFn: () => api.programs.getById(id),
  });

  const update = useMutation({
    mutationFn: (input: UpdateProgramInput) => api.programs.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.programs.detail(id),
      });
    },
  });

  const activate = useMutation({
    mutationFn: () => api.programs.update(id, { status: "active" }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.programs.detail(id),
      });
    },
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    update,
    activate,
  };
}
