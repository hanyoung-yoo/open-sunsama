import * as React from "react";
import { Download, Loader2, Plug, Plus } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import type { IntegrationProviderInfo } from "@open-sunsama/types";
import {
  useDisconnectIntegration,
  useIntegrationAccounts,
  useIntegrationProviders,
} from "@/hooks/useIntegrations";
import { ImportTaskDialog } from "@/components/kanban/import-task-dialog";
import { ConnectIntegrationDialog } from "./connect-integration-dialog";
import { IntegrationAccountCard } from "./integration-account-card";
import { getIntegrationProviderConfig } from "./integration-provider-icons";

export function IntegrationsSettings() {
  const { data: providers = [] } = useIntegrationProviders();
  const { data: accounts = [], isLoading } = useIntegrationAccounts();
  const disconnectMutation = useDisconnectIntegration();

  const [connectProvider, setConnectProvider] =
    React.useState<IntegrationProviderInfo | null>(null);
  const [isImportOpen, setIsImportOpen] = React.useState(false);

  const handleDisconnect = (accountId: string, label: string) => {
    // Disconnecting keeps every imported task, so a plain confirm is
    // proportionate — nothing here is destructive.
    if (
      !window.confirm(
        `${label} 연결을 해제할까요? 가져온 할 일은 남지만 더 이상 새로 고칠 수 없어요.`
      )
    ) {
      return;
    }
    disconnectMutation.mutate(accountId);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plug className="h-5 w-5" />
            할 일 소스
          </CardTitle>
          <CardDescription>
            도구를 연결한 뒤 링크를 붙여넣어 할 일을 하나씩 가져오세요: <span className="font-medium">⌘K</span>를 누르고{" "}
            <span className="font-medium">링크로 할 일 가져오기</span>를 고르거나
            아래 버튼을 쓰세요. 자동으로 동기화되지 않고, 원본에는 아무것도
            쓰지 않아요.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : accounts.length > 0 ? (
            <div className="space-y-3">
              {accounts.map((account) => (
                <IntegrationAccountCard
                  key={account.id}
                  account={account}
                  onDisconnect={() =>
                    handleDisconnect(account.id, account.label)
                  }
                />
              ))}
            </div>
          ) : (
            <p className="py-2 text-sm text-muted-foreground">
              {providers.length ? "연결된 할 일 소스가 아직 없어요." : "사용 가능한 할 일 소스가 아직 없어요."}
            </p>
          )}

          <div className="flex flex-wrap gap-2 border-t pt-4">
            {accounts.length > 0 && (
              <Button onClick={() => setIsImportOpen(true)}>
                <Download className="mr-2 h-4 w-4" />
                할 일 가져오기
              </Button>
            )}
            {providers.map((provider) => {
              const config = getIntegrationProviderConfig(provider.id);
              const Icon = config.icon;
              return (
                <Button
                  key={provider.id}
                  variant="outline"
                  onClick={() => setConnectProvider(provider)}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  <Plus className="mr-1 h-3 w-3" />
                  {provider.displayName}
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <ImportTaskDialog open={isImportOpen} onOpenChange={setIsImportOpen} />

      <ConnectIntegrationDialog
        provider={connectProvider}
        open={connectProvider !== null}
        onOpenChange={(open) => {
          if (!open) setConnectProvider(null);
        }}
      />
    </div>
  );
}
