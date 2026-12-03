import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  ApiKey,
  CreateApiKeyInput,
  CreateApiKeyResponse,
} from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { toast } from "@/hooks/use-toast";

/**
 * Query key factory for API keys
 */
export const apiKeyKeys = {
  all: ["apiKeys"] as const,
  lists: () => [...apiKeyKeys.all, "list"] as const,
  detail: (id: string) => [...apiKeyKeys.all, "detail", id] as const,
};

/**
 * Fetch all API keys for the current user
 */
export function useApiKeys() {
  return useQuery({
    queryKey: apiKeyKeys.lists(),
    queryFn: async (): Promise<ApiKey[]> => {
      const api = getApi();
      return await api.apiKeys.list();
    },
  });
}

/**
 * Create a new API key
 */
export function useCreateApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateApiKeyInput): Promise<CreateApiKeyResponse> => {
      const api = getApi();
      return await api.apiKeys.create(data);
    },
    onSuccess: (response) => {
      // Invalidate and refetch API keys list
      queryClient.invalidateQueries({ queryKey: apiKeyKeys.lists() });

      toast({
        title: "API 키를 만들었어요",
        description: `"${response.apiKey.name}" 키를 만들었어요. 지금 바로 복사해 두세요!`,
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "API 키를 만들지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

/**
 * Revoke an API key
 */
export function useRevokeApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<string> => {
      const api = getApi();
      await api.apiKeys.revoke(id);
      return id;
    },
    onSuccess: () => {
      // Invalidate and refetch API keys list
      queryClient.invalidateQueries({ queryKey: apiKeyKeys.lists() });

      toast({
        title: "API 키를 폐기했어요",
        description: "이 API 키는 영구적으로 폐기됐어요.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "API 키를 폐기하지 못했어요",
        description: error instanceof Error ? error.message : "알 수 없는 오류",
      });
    },
  });
}

// Re-export types for convenience
export type { ApiKey, CreateApiKeyInput, CreateApiKeyResponse };
