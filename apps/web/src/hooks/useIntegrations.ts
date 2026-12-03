import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  ConnectIntegrationRequest,
  IntegrationAccount,
  IntegrationProviderInfo,
  Task,
  TaskExternalLink,
} from "@open-sunsama/types";
import { isApiError } from "@open-sunsama/api-client";
import { getApiClient } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { integrationKeys, taskKeys } from "@/lib/query-keys";

export { integrationKeys };

export interface ImportTaskResult {
  task: Task;
  link: TaskExternalLink;
  alreadyExisted: boolean;
}

/**
 * Turn a provider failure into something a person can act on. "It didn't
 * work" is the same message for a revoked token, a private task and a
 * typo, but only one of those is the user's to fix.
 */
function describeIntegrationError(
  error: unknown,
  fallbackTitle: string
): { title: string; description: string } {
  if (isApiError(error)) {
    switch (error.code) {
      case "PROVIDER_CREDENTIAL_INVALID":
        return { title: "토큰이 거부됐어요", description: error.message };
      case "INVALID_CREDENTIALS":
        return { title: "토큰을 확인하세요", description: error.message };
      case "UNRECOGNIZED_REFERENCE":
        return { title: "인식할 수 없는 링크예요", description: error.message };
      case "EXTERNAL_TASK_NOT_FOUND":
        return { title: "할 일을 찾을 수 없어요", description: error.message };
      case "PROVIDER_RATE_LIMITED":
        return {
          title: "요청 한도 초과",
          description: "제공업체가 요청을 제한하고 있어요. 잠시 후 다시 시도하세요.",
        };
      default:
        return { title: fallbackTitle, description: error.message };
    }
  }
  return {
    title: fallbackTitle,
    description:
      error instanceof Error ? error.message : "문제가 생겼어요.",
  };
}

/** What can be connected, and which fields the connect dialog renders. */
export function useIntegrationProviders() {
  return useQuery({
    queryKey: integrationKeys.providers(),
    queryFn: async (): Promise<IntegrationProviderInfo[]> => {
      const client = getApiClient();
      const response = await client.get<{
        success: boolean;
        data: IntegrationProviderInfo[];
      }>("integrations/providers");
      return response.data;
    },
    // The registry only changes on deploy.
    staleTime: Infinity,
  });
}

export function useIntegrationAccounts() {
  return useQuery({
    queryKey: integrationKeys.accounts(),
    queryFn: async (): Promise<IntegrationAccount[]> => {
      const client = getApiClient();
      const response = await client.get<{
        success: boolean;
        data: IntegrationAccount[];
      }>("integrations/accounts");
      return response.data;
    },
  });
}

export function useConnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      body: ConnectIntegrationRequest
    ): Promise<IntegrationAccount> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: IntegrationAccount;
      }>("integrations/accounts", body);
      return response.data;
    },
    onSuccess: (account) => {
      queryClient.invalidateQueries({ queryKey: integrationKeys.accounts() });
      toast({
        title: `${account.label} 연결됨`,
        description: "이제 링크를 붙여 넣어 할 일을 가져올 수 있어요.",
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "연결할 수 없어요"),
        variant: "destructive",
      });
    },
  });
}

export function useDisconnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (accountId: string): Promise<void> => {
      const client = getApiClient();
      await client.delete(`integrations/accounts/${accountId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: integrationKeys.accounts() });
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast({
        title: "연결 해제됨",
        description:
          "가져온 할 일은 그대로 남지만 더 이상 새로고침할 수 없어요.",
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "연결을 해제할 수 없어요"),
        variant: "destructive",
      });
    },
  });
}

/** Import one task from a pasted link or id. */
export function useImportTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (reference: string): Promise<ImportTaskResult> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: ImportTaskResult;
      }>("integrations/import", { reference });
      return response.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      toast({
        title: result.alreadyExisted
          ? "이미 가져왔어요"
          : "할 일을 가져왔어요",
        description: result.alreadyExisted
          ? `"${result.task.title}"은(는) 이미 백로그에 있어요.`
          : `"${result.task.title}"을(를) 백로그에 담았어요.`,
      });
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "가져올 수 없어요"),
        variant: "destructive",
      });
    },
  });
}

/** Pull a linked task's current values from the provider. */
export function useRefreshLinkedTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      linkId: string
    ): Promise<{ task: Task; link: TaskExternalLink }> => {
      const client = getApiClient();
      const response = await client.post<{
        success: boolean;
        data: { task: Task; link: TaskExternalLink };
      }>(`integrations/links/${linkId}/refresh`);
      return response.data;
    },
    onSuccess: ({ link }) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.all });
      if (link.status === "orphaned") {
        toast({
          title: "원본이 사라졌어요",
          description:
            "원본에서 이 할 일이 사라졌어요. 로컬 사본은 그대로예요.",
        });
      } else {
        toast({ title: "원본에서 새로고침했어요" });
      }
    },
    onError: (error) => {
      toast({
        ...describeIntegrationError(error, "새로고침할 수 없어요"),
        variant: "destructive",
      });
    },
  });
}
