import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateObjectiveInput, UpdateObjectiveInput } from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { objectiveKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

export function useObjectives(weekStart: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: objectiveKeys.week(weekStart),
    queryFn: () => getApi().objectives.list({ periodStart: weekStart }),
    enabled: !!user,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: objectiveKeys.all });
}
const onError = (error: Error) =>
  toast({ title: "Couldn't save objective", description: error.message, variant: "destructive" });

export function useCreateObjective() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CreateObjectiveInput) => getApi().objectives.create(input),
    onSuccess: invalidate,
    onError,
  });
}

export function useUpdateObjective() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateObjectiveInput }) =>
      getApi().objectives.update(id, data),
    onSuccess: invalidate,
    onError,
  });
}

export function useDeleteObjective() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => getApi().objectives.delete(id),
    onSuccess: invalidate,
    onError,
  });
}
