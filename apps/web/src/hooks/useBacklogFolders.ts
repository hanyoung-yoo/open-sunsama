import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { backlogFolderKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

export function useBacklogFolders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: backlogFolderKeys.all,
    queryFn: () => getApi().backlogFolders.list(),
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
}

export function useCreateBacklogFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => getApi().backlogFolders.create(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: backlogFolderKeys.all }),
    onError: () => toast({ title: "Couldn't create the folder", variant: "destructive" }),
  });
}

export function useRenameBacklogFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      getApi().backlogFolders.rename(id, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: backlogFolderKeys.all }),
  });
}

export function useDeleteBacklogFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getApi().backlogFolders.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: backlogFolderKeys.all });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
}
