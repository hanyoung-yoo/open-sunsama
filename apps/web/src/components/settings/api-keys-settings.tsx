import * as React from "react";
import { Key, Plus, Loader2, AlertCircle } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Button,
} from "@/components/ui";
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from "@/hooks/useApiKeys";
import type { ApiKey, CreateApiKeyInput, CreateApiKeyResponse } from "@open-sunsama/types";
import { ApiKeyCard } from "./api-key-card";
import { CreateApiKeyDialog } from "./create-api-key-dialog";
import { RevokeKeyDialog } from "./revoke-key-dialog";

/**
 * API Keys settings tab content
 * Displays list of keys and provides create/revoke functionality
 */
export function ApiKeysSettings() {
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false);
  const [revokeDialogOpen, setRevokeDialogOpen] = React.useState(false);
  const [keyToRevoke, setKeyToRevoke] = React.useState<ApiKey | null>(null);

  const { data: apiKeys, isLoading, isError, error } = useApiKeys();
  const createMutation = useCreateApiKey();
  const revokeMutation = useRevokeApiKey();

  const handleCreateKey = async (data: CreateApiKeyInput): Promise<CreateApiKeyResponse> => {
    return createMutation.mutateAsync(data);
  };

  const handleRevokeClick = (apiKey: ApiKey) => {
    setKeyToRevoke(apiKey);
    setRevokeDialogOpen(true);
  };

  const handleRevokeConfirm = async () => {
    if (!keyToRevoke) return;

    try {
      await revokeMutation.mutateAsync(keyToRevoke.id);
      setRevokeDialogOpen(false);
      setKeyToRevoke(null);
    } catch {
      // Error handled by mutation
    }
  };

  const handleRevokeDialogChange = (open: boolean) => {
    setRevokeDialogOpen(open);
    if (!open) {
      setKeyToRevoke(null);
    }
  };

  // All keys are active (expired ones would be filtered out separately if needed)
  const activeKeys = apiKeys ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>API 키</CardTitle>
          <CardDescription>
            외부 연동과 서드파티 앱용 API 키를 관리해요
          </CardDescription>
        </div>
        <Button
          className="w-full shrink-0 sm:w-auto"
          onClick={() => setCreateDialogOpen(true)}
        >
          <Plus className="mr-2 h-4 w-4" />
          새 키 만들기
        </Button>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Security Notice */}
        <div className="rounded-lg border bg-muted/50 p-4">
          <div className="flex items-start gap-3">
            <Key className="mt-0.5 h-5 w-5 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-sm font-medium">API 키 보안</p>
              <p className="text-xs text-muted-foreground">
                API 키는 HyCalendar 데이터에 접근할 수 있는 권한을 줘요. 안전하게 보관하고 공개하지 마세요. 키는 만들 때 한 번만 보여요. 폐기한 키는 복원할 수 없어요.
              </p>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Error State */}
        {isError && (
          <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <p className="text-sm text-destructive">
                API 키를 불러오지 못했어요: {error instanceof Error ? error.message : "알 수 없는 오류"}
              </p>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !isError && apiKeys?.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <Key className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-medium">API 키가 없어요</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              아직 만든 API 키가 없어요. 외부 앱과 연동하려면 키를 만드세요.
            </p>
            <Button
              className="mt-4"
              onClick={() => setCreateDialogOpen(true)}
            >
              <Plus className="mr-2 h-4 w-4" />
              첫 키 만들기
            </Button>
          </div>
        )}

        {/* Active Keys */}
        {!isLoading && !isError && activeKeys.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-muted-foreground">
              활성 키 ({activeKeys.length})
            </h3>
            <div className="space-y-2">
              {activeKeys.map((apiKey: ApiKey) => (
                <ApiKeyCard
                  key={apiKey.id}
                  apiKey={apiKey}
                  onRevoke={handleRevokeClick}
                />
              ))}
            </div>
          </div>
        )}


      </CardContent>

      {/* Dialogs */}
      <CreateApiKeyDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSubmit={handleCreateKey}
        isLoading={createMutation.isPending}
      />

      <RevokeKeyDialog
        apiKey={keyToRevoke}
        open={revokeDialogOpen}
        onOpenChange={handleRevokeDialogChange}
        onConfirm={handleRevokeConfirm}
        isLoading={revokeMutation.isPending}
      />
    </Card>
  );
}
